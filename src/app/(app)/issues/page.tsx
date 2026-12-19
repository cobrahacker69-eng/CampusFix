import { Suspense } from "react";
import { requireSessionContext } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { IssueDirectory } from "@/components/issues/issue-directory";
import { Skeleton } from "@/components/ui/primitives";
import type { Building, IssueCategory } from "@/types/domain";

interface IssuesPageProps {
  searchParams: Promise<{
    q?: string;
    status?: string;
    priority?: string;
    buildingId?: string;
    scope?: string;
    archived?: string;
  }>;
}

async function IssuesPageContent({ searchParams }: IssuesPageProps) {
  const session = await requireSessionContext();
  const supabase = await createSupabaseServerClient();
  const params = await searchParams;

  if (!supabase) {
    return <p className="text-sm text-muted-foreground">Supabase is not configured.</p>;
  }

  const [{ data: buildings }, { data: categories }] = await Promise.all([
    supabase
      .from("buildings")
      .select("*")
      .eq("campus_id", session.campus.id)
      .eq("is_active", true)
      .order("code"),
    supabase
      .from("issue_categories")
      .select("*")
      .eq("campus_id", session.campus.id)
      .eq("is_active", true)
      .order("name"),
  ]);

  return (
    <IssueDirectory
      initialQuery={params.q ?? ""}
      initialStatus={params.status ?? ""}
      initialPriority={params.priority ?? ""}
      initialBuildingId={params.buildingId ?? ""}
      initialScope={params.scope === "mine" ? "mine" : "all"}
      initialArchived={params.archived === "true"}
      userRole={session.role}
      buildings={(buildings ?? []) as Building[]}
      categories={(categories ?? []) as IssueCategory[]}
    />
  );
}

export default function IssuesPage(props: IssuesPageProps) {
  return (
    <Suspense fallback={<Skeleton className="h-[520px] w-full" />}>
      <IssuesPageContent searchParams={props.searchParams} />
    </Suspense>
  );
}
