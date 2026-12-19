import { Suspense } from "react";
import { requireSessionContext } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { SettingsClient } from "@/components/settings/settings-client";
import { Skeleton } from "@/components/ui/primitives";

async function SettingsContent() {
  const session = await requireSessionContext();
  const supabase = await createSupabaseServerClient();

  let submittedCount = 0;
  let openCount = 0;
  let confirmedCount = 0;
  let totalAccountSubmitted = 0;
  let totalAccountOpen = 0;

  if (supabase) {
    const [{ data: issues }, { count: confCount }] = await Promise.all([
      supabase
        .from("issues")
        .select("status, campus_id")
        .eq("reporter_id", session.user.id),
      supabase
        .from("issue_confirmations")
        .select("id", { count: "exact", head: true })
        .eq("user_id", session.user.id)
        .eq("campus_id", session.campus.id),
    ]);
    const list = issues ?? [];
    totalAccountSubmitted = list.length;
    totalAccountOpen = list.filter(
      (i) => !["CLOSED", "REJECTED", "DUPLICATE"].includes(i.status)
    ).length;

    const campusList = list.filter((i) => i.campus_id === session.campus.id);
    submittedCount = campusList.length;
    openCount = campusList.filter(
      (i) => !["CLOSED", "REJECTED", "DUPLICATE"].includes(i.status)
    ).length;
    confirmedCount = confCount ?? 0;
  }

  return (
    <SettingsClient
      session={session}
      activitySummary={{
        submittedCount,
        openCount,
        confirmedCount,
        totalAccountSubmitted,
        totalAccountOpen,
      }}
    />
  );
}

export default function SettingsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-[520px] w-full" />}>
      <SettingsContent />
    </Suspense>
  );
}
