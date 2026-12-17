import { Suspense } from "react";
import { requireSessionContext } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { AnnouncementsAdminClient } from "@/components/admin/announcements-admin-client";
import { Skeleton } from "@/components/ui/primitives";

async function AnnouncementsAdminContent() {
  const session = await requireSessionContext(["ADMINISTRATOR"]);
  const supabase = await createSupabaseServerClient();
  if (!supabase) return <p className="text-sm text-muted-foreground">Supabase not configured.</p>;

  const { data } = await supabase
    .from("announcements")
    .select("*")
    .eq("campus_id", session.campus.id)
    .order("created_at", { ascending: false });

  return <AnnouncementsAdminClient initialRows={data ?? []} />;
}

export default function AdminAnnouncementsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-[420px] w-full" />}>
      <AnnouncementsAdminContent />
    </Suspense>
  );
}
