import { Suspense } from "react";
import { requireSessionContext } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { NotificationsClient } from "@/components/notifications/notifications-client";
import type { NotificationItem } from "@/components/shell/notification-bell";
import { Skeleton } from "@/components/ui/primitives";

async function NotificationsContent() {
  const session = await requireSessionContext();
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return <p className="text-sm text-muted-foreground">Supabase is not configured.</p>;
  }

  const { data } = await supabase
    .from("notifications")
    .select("*")
    .eq("user_id", session.user.id)
    .eq("campus_id", session.campus.id)
    .order("created_at", { ascending: false })
    .limit(50);

  return <NotificationsClient initialItems={(data ?? []) as NotificationItem[]} />;
}

export default function NotificationsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-[420px] w-full" />}>
      <NotificationsContent />
    </Suspense>
  );
}
