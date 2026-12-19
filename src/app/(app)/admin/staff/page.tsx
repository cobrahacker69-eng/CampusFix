import { Suspense } from "react";
import { requireSessionContext } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { StaffAdminClient, type MemberRow } from "@/components/admin/staff-admin-client";
import { Skeleton } from "@/components/ui/primitives";

async function StaffAdminContent() {
  const session = await requireSessionContext(["ADMINISTRATOR"]);
  const supabase = await createSupabaseServerClient();
  if (!supabase) return <p className="text-sm text-muted-foreground">Supabase not configured.</p>;

  const [{ data }, { data: departments }, { data: accessRequests }] = await Promise.all([
    supabase
      .from("campus_memberships")
      .select(
        "id, user_id, role, is_active, department_id, specialization, availability_status, profiles:user_id!inner(full_name, email, enrollment_or_employee_id, academic_department)"
      )
      .eq("campus_id", session.campus.id)
      .order("created_at", { ascending: true }),
    supabase
      .from("departments")
      .select("id, code, name, kind")
      .eq("campus_id", session.campus.id)
      .order("name"),
    supabase
      .from("role_access_requests")
      .select("*, reviewer:reviewed_by(full_name)")
      .eq("campus_id", session.campus.id)
      .order("created_at", { ascending: false }),
  ]);

  return (
    <StaffAdminClient
      initialMembers={(data ?? []) as unknown as MemberRow[]}
      initialAccessRequests={(accessRequests ?? []) as unknown as never[]}
      departments={(departments ?? []) as Array<{ id: string; code: string; name: string; kind: string }>}
      currentUserId={session.user.id}
    />
  );
}

export default function AdminStaffPage() {
  return (
    <Suspense fallback={<Skeleton className="h-[460px] w-full" />}>
      <StaffAdminContent />
    </Suspense>
  );
}
