import { Suspense } from "react";
import { requireSessionContext } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { StaffAdminClient, type MemberRow } from "@/components/admin/staff-admin-client";
import { Skeleton } from "@/components/ui/primitives";

async function StaffAdminContent() {
  const session = await requireSessionContext(["ADMINISTRATOR"]);
  const supabase = await createSupabaseServerClient();
  if (!supabase) return <p className="text-sm text-muted-foreground">Supabase not configured.</p>;

  const { data } = await supabase
    .from("campus_memberships")
    .select(
      "id, user_id, role, is_active, profiles:user_id(full_name, email, enrollment_or_employee_id, academic_department)"
    )
    .eq("campus_id", session.campus.id)
    .order("created_at", { ascending: true });

  return (
    <StaffAdminClient
      initialMembers={(data ?? []) as unknown as MemberRow[]}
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
