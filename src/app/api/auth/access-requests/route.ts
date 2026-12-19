import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@supabase/supabase-js";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getSessionContext } from "@/lib/auth/session";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { ensurePendingAccessRequestFromMetadata } from "@/lib/auth/access-request-server";

const createAccessRequestSchema = z.object({
  campusSlug: z.literal("msrit-bengaluru").default("msrit-bengaluru"),
  requestedRole: z.enum(["TECHNICIAN", "FACULTY"]),
  identifier: z.string().trim().min(2, "Employee or institutional ID is required.").max(60),
  department: z.string().trim().max(100).optional().nullable(),
  designation: z.string().trim().max(100).optional().nullable(),
  specialization: z.string().trim().max(120).optional().nullable(),
  justification: z
    .string()
    .trim()
    .min(10, "Provide a brief justification (at least 10 characters).")
    .max(1000),
});

const reviewSchema = z.object({
  requestId: z.string().uuid(),
  decision: z.enum(["APPROVED", "REJECTED"]),
  reviewNotes: z.string().trim().max(1000).optional().nullable(),
});

export async function GET() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  await ensurePendingAccessRequestFromMetadata(user);

  const ctx = await getSessionContext();
  if (!ctx) {
    // User has no active campus membership yet: return only their own requests
    const { data } = await supabase
      .from("role_access_requests")
      .select("*, campuses(name, slug)")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false });
    return NextResponse.json({ requests: data ?? [] });
  }

  if (ctx.role === "ADMINISTRATOR") {
    const { data } = await supabase
      .from("role_access_requests")
      .select("*, reviewer:reviewed_by(full_name)")
      .eq("campus_id", ctx.campus.id)
      .order("created_at", { ascending: false });
    return NextResponse.json({ requests: data ?? [] });
  }

  const { data } = await supabase
    .from("role_access_requests")
    .select("*, campuses(name, slug)")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });
  return NextResponse.json({ requests: data ?? [] });
}

export async function POST(request: Request) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });

  // Require a verified authenticated identity before submitting privileged access requests
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user || !user.email) {
    return NextResponse.json(
      { error: "Sign in with a verified CampusFix account before requesting privileged role access." },
      { status: 401 }
    );
  }

  const rl = checkRateLimit(`access-req:${user.id}`, 10, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many requests. Please wait a minute." }, { status: 429 });
  }

  const body = await request.json().catch(() => null);
  const parsed = createAccessRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid access request details." },
      { status: 400 }
    );
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    return NextResponse.json({ error: "Server credentials not configured" }, { status: 503 });
  }

  const admin = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const [{ data: campus }, { data: profile }] = await Promise.all([
    admin
      .from("campuses")
      .select("id, name")
      .eq("slug", parsed.data.campusSlug)
      .eq("is_active", true)
      .maybeSingle(),
    admin.from("profiles").select("id, full_name, email").eq("id", user.id).maybeSingle(),
  ]);

  if (!campus) {
    return NextResponse.json({ error: "Selected campus is invalid or inactive." }, { status: 400 });
  }
  if (!profile) {
    return NextResponse.json({ error: "Verified profile record not found." }, { status: 400 });
  }

  // Prevent duplicate pending requests for same (user, campus, role)
  const { data: existingPending } = await admin
    .from("role_access_requests")
    .select("id")
    .eq("user_id", user.id)
    .eq("campus_id", campus.id)
    .eq("requested_role", parsed.data.requestedRole)
    .eq("status", "PENDING")
    .maybeSingle();

  if (existingPending) {
    return NextResponse.json(
      { error: `You already have a pending ${parsed.data.requestedRole} request for ${campus.name}.` },
      { status: 409 }
    );
  }

  const { data: inserted, error: insErr } = await admin
    .from("role_access_requests")
    .insert({
      campus_id: campus.id,
      user_id: user.id,
      email: profile.email,
      full_name: profile.full_name,
      requested_role: parsed.data.requestedRole,
      identifier: parsed.data.identifier,
      department: parsed.data.department?.trim() || null,
      designation: parsed.data.designation?.trim() || null,
      specialization: parsed.data.specialization?.trim() || null,
      justification: parsed.data.justification,
      status: "PENDING",
    })
    .select("*")
    .single();

  if (insErr) {
    return NextResponse.json({ error: insErr.message }, { status: 400 });
  }

  await admin.from("audit_logs").insert({
    campus_id: campus.id,
    actor_id: user.id,
    action: "ROLE_ACCESS_REQUEST_SUBMITTED",
    target_table: "role_access_requests",
    target_id: inserted.id,
    metadata: { requested_role: parsed.data.requestedRole },
  });

  // Notify active campus administrator(s) of new role access request
  const { data: admins } = await admin
    .from("campus_memberships")
    .select("user_id")
    .eq("campus_id", campus.id)
    .eq("role", "ADMINISTRATOR")
    .eq("is_active", true);
  if (admins && admins.length > 0) {
    await admin.from("notifications").insert(
      admins.map((a) => ({
        campus_id: campus.id,
        user_id: a.user_id,
        type: "NEW_ACCESS_REQUEST",
        title: `New ${parsed.data.requestedRole} access request`,
        body: `${profile.full_name} requested ${parsed.data.requestedRole} access for ${campus.name}.`,
        link_url: "/admin/staff",
      }))
    );
  }

  return NextResponse.json({ request: inserted }, { status: 201 });
}

export async function PATCH(request: Request) {
  const ctx = await getSessionContext();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (ctx.role !== "ADMINISTRATOR") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await request.json().catch(() => null);
  const parsed = reviewSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid review payload." }, { status: 400 });
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });

  const { data, error } = await supabase.rpc("review_role_access_request", {
    p_request_id: parsed.data.requestId,
    p_decision: parsed.data.decision,
    p_review_notes: parsed.data.reviewNotes ?? null,
  });

  if (error) {
    const status = error.message.toLowerCase().includes("forbidden") ? 403 : 400;
    return NextResponse.json({ error: error.message }, { status });
  }

  return NextResponse.json({ result: data });
}
