import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ensurePendingAccessRequestFromMetadata } from "@/lib/auth/access-request-server";
import {
  PendingApprovalClient,
  type PendingRequestSummary,
} from "@/components/auth/pending-approval-client";

async function PendingApprovalContent() {
  await connection();
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    redirect("/login");
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    redirect("/login");
  }

  await ensurePendingAccessRequestFromMetadata(user);

  const [{ data: profile }, { data: requests }, { data: memberships }] = await Promise.all([
    supabase.from("profiles").select("full_name, email").eq("id", user.id).maybeSingle(),
    supabase
      .from("role_access_requests")
      .select(
        "id, campus_id, requested_role, identifier, department, designation, specialization, status, review_notes, created_at, campuses(name, slug)"
      )
      .eq("user_id", user.id)
      .order("created_at", { ascending: false }),
    supabase
      .from("campus_memberships")
      .select("campus_id, role")
      .eq("user_id", user.id)
      .eq("is_active", true),
  ]);

  return (
    <PendingApprovalClient
      fullName={
        profile?.full_name ??
        (typeof user.user_metadata?.full_name === "string" ? user.user_metadata.full_name : "Applicant")
      }
      email={profile?.email ?? user.email ?? ""}
      initialRequests={(requests ?? []) as unknown as PendingRequestSummary[]}
      approvedRoles={(memberships ?? []).map((m) => ({
        campusId: m.campus_id,
        role: m.role,
      }))}
    />
  );
}

export default function PendingApprovalPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-950 text-slate-300">
          Checking approval status…
        </div>
      }
    >
      <PendingApprovalContent />
    </Suspense>
  );
}
