import { NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ensurePendingAccessRequestFromMetadata } from "@/lib/auth/access-request-server";

const portalLoginSchema = z.object({
  email: z.string().trim().email("Enter a valid email address."),
  password: z.string().min(1, "Password is required."),
  expectedRole: z.enum(["STUDENT", "FACULTY", "TECHNICIAN", "ADMINISTRATOR"]),
});

const ROLE_DISPLAY: Record<string, string> = {
  STUDENT: "Student",
  FACULTY: "Faculty",
  TECHNICIAN: "Technician",
  ADMINISTRATOR: "Administrator",
};

const NO_STORE_HEADERS = {
  "Cache-Control": "private, no-store, max-age=0, must-revalidate",
};

export async function POST(request: Request) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json(
      { error: "Supabase authentication is not configured." },
      { status: 503, headers: NO_STORE_HEADERS }
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = portalLoginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid login credentials." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const { email, password, expectedRole } = parsed.data;

  const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (authError || !authData.user) {
    const rawMsg = authError?.message ?? "Authentication failed.";
    const code = (authError as { code?: string } | null)?.code ?? "";
    const status = (authError as { status?: number } | null)?.status === 429 ? 429 : 401;
    return NextResponse.json(
      { error: rawMsg, code },
      { status, headers: NO_STORE_HEADERS }
    );
  }

  const user = authData.user;

  // Resolve MSRIT campus and active membership strictly on the server
  const [{ data: msritCampus, error: campusErr }, { data: memberships, error: memErr }] =
    await Promise.all([
      supabase
        .from("campuses")
        .select("id, slug, name")
        .eq("slug", "msrit-bengaluru")
        .eq("is_active", true)
        .maybeSingle(),
      supabase
        .from("campus_memberships")
        .select("id, campus_id, role, is_active, campuses(slug, name)")
        .eq("user_id", user.id)
        .eq("is_active", true),
    ]);

  if (campusErr || memErr || !msritCampus) {
    await supabase.auth.signOut({ scope: "local" }).catch(() => {});
    return NextResponse.json(
      { error: "Unable to verify campus membership. Please try again." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }

  const msritMembership = (memberships ?? []).find((m) => m.campus_id === msritCampus.id);
  if (!msritMembership) {
    await supabase.auth.signOut({ scope: "local" }).catch(() => {});
    return NextResponse.json(
      {
        error: "No active MSRIT campus membership is assigned to this account.",
        code: "NO_MEMBERSHIP",
      },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  const actualRole = msritMembership.role as string;

  // Ensure any verified Technician/Faculty signup metadata has a pending access request row
  if (user.user_metadata?.pending_access_request) {
    await ensurePendingAccessRequestFromMetadata(user);
  }

  // Check if user is a pending/rejected Technician or Faculty applicant
  if (actualRole !== expectedRole) {
    if (
      (expectedRole === "TECHNICIAN" || expectedRole === "FACULTY") &&
      actualRole === "STUDENT"
    ) {
      const { data: reqs } = await supabase
        .from("role_access_requests")
        .select("id, requested_role, status")
        .eq("user_id", user.id)
        .eq("campus_id", msritCampus.id)
        .eq("requested_role", expectedRole)
        .order("created_at", { ascending: false })
        .limit(1);

      const latestReq = reqs?.[0];
      if (latestReq && (latestReq.status === "PENDING" || latestReq.status === "REJECTED")) {
        return NextResponse.json(
          {
            status: "pending_approval",
            userId: user.id,
            role: actualRole,
            requestedRole: expectedRole,
            requestStatus: latestReq.status,
            redirectTo: "/auth/pending-approval",
          },
          { status: 200, headers: NO_STORE_HEADERS }
        );
      }
    }

    // Fail-closed: clear the session cookie immediately so wrong-role login never leaves an active session
    await supabase.auth.signOut({ scope: "local" }).catch(() => {});
    const actualLabel = ROLE_DISPLAY[actualRole] ?? actualRole;
    const expectedLabel = ROLE_DISPLAY[expectedRole] ?? expectedRole;
    return NextResponse.json(
      {
        error: `This account is authorized for the ${actualLabel} workspace, not ${expectedLabel}. Please select the correct role.`,
        code: "ROLE_MISMATCH",
        actualRole,
        expectedRole,
      },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  // Also ensure a pending Technician/Faculty applicant cannot enter Student workspace
  if (actualRole === "STUDENT") {
    const { data: pendingStaffReq } = await supabase
      .from("role_access_requests")
      .select("id")
      .eq("user_id", user.id)
      .eq("campus_id", msritCampus.id)
      .eq("status", "PENDING")
      .in("requested_role", ["TECHNICIAN", "FACULTY"])
      .limit(1)
      .maybeSingle();

    if (pendingStaffReq) {
      return NextResponse.json(
        {
          status: "pending_approval",
          userId: user.id,
          role: actualRole,
          redirectTo: "/auth/pending-approval",
        },
        { status: 200, headers: NO_STORE_HEADERS }
      );
    }
  }

  // Ensure active_campus_id preference is synced to MSRIT
  const { error: prefErr } = await supabase.from("user_preferences").upsert(
    {
      user_id: user.id,
      active_campus_id: msritCampus.id,
    },
    { onConflict: "user_id" }
  );

  if (prefErr) {
    await supabase.auth.signOut({ scope: "local" }).catch(() => {});
    return NextResponse.json(
      { error: "Failed to synchronize campus session preference." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }

  return NextResponse.json(
    {
      status: "authorized",
      userId: user.id,
      role: actualRole,
      campusId: msritCampus.id,
      campusSlug: msritCampus.slug,
      redirectTo: "/dashboard",
    },
    { status: 200, headers: NO_STORE_HEADERS }
  );
}
