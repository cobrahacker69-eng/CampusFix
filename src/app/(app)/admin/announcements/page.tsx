import { Suspense } from "react";
import { requireSessionContext } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { AnnouncementsAdminClient } from "@/components/admin/announcements-admin-client";
import { Skeleton } from "@/components/ui/primitives";

async function AnnouncementsAdminContent() {
  const session = await requireSessionContext(["ADMINISTRATOR"]);
  const supabase = await createSupabaseServerClient();
  if (!supabase) return <p className="text-sm text-muted-foreground">Supabase not configured.</p>;

  const [{ data }, { data: departments }, { data: members }] = await Promise.all([
    supabase
      .from("announcements")
      .select("*")
      .eq("campus_id", session.campus.id)
      .order("created_at", { ascending: false }),
    supabase
      .from("departments")
      .select("id, code, name")
      .eq("campus_id", session.campus.id)
      .order("name"),
    supabase
      .from("campus_memberships")
      .select("role, department_id, profiles:user_id!inner(id)")
      .eq("campus_id", session.campus.id)
      .eq("is_active", true),
  ]);

  return (
    <AnnouncementsAdminClient
      campusName={session.campus.name}
      initialRows={data ?? []}
      departments={(departments ?? []) as Array<{ id: string; code: string; name: string }>}
      activeMembers={(members ?? []) as Array<{ role: string; department_id: string | null }>}
    />
  );
}

export default function AdminAnnouncementsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-[420px] w-full" />}>
      <AnnouncementsAdminContent />
    </Suspense>
  );
}
