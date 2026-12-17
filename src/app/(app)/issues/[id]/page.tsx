import { Suspense } from "react";
import { requireSessionContext } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { IssueDetailClient } from "@/components/issues/issue-detail-client";
import { Skeleton } from "@/components/ui/primitives";

interface IssueDetailPageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ created?: string }>;
}

async function IssueDetailContent({ params, searchParams }: IssueDetailPageProps) {
  const session = await requireSessionContext();
  const { id } = await params;
  const query = await searchParams;
  const supabase = await createSupabaseServerClient();

  let technicians: Array<{ id: string; full_name: string; email: string }> = [];
  if (session.role === "ADMINISTRATOR" && supabase) {
    const { data: staffRows } = await supabase
      .from("campus_memberships")
      .select("user_id, role, profiles:user_id(id, full_name, email)")
      .eq("campus_id", session.campus.id)
      .eq("is_active", true)
      .in("role", ["TECHNICIAN", "ADMINISTRATOR"]);

    technicians = (staffRows ?? [])
      .map((r) => (r as unknown as { profiles?: { id: string; full_name: string; email: string } }).profiles)
      .filter((p): p is { id: string; full_name: string; email: string } => Boolean(p));
  }

  return (
    <IssueDetailClient
      issueId={id}
      justCreated={query.created === "1"}
      role={session.role}
      emergencyPhone={session.campus.emergency_phone}
      technicians={technicians}
    />
  );
}

export default function IssueDetailPage(props: IssueDetailPageProps) {
  return (
    <Suspense fallback={<Skeleton className="h-[520px] w-full" />}>
      <IssueDetailContent params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}
