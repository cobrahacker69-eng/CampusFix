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

  let technicians: Array<{
    id: string;
    full_name: string;
    email: string;
    specialization: string | null;
    availability_status: string;
    department_name: string | null;
    active_count: number;
    overdue_count: number;
  }> = [];

  if (session.role === "ADMINISTRATOR" && supabase) {
    const now = new Date();
    const [{ data: staffRows }, { data: openWos }] = await Promise.all([
      supabase
        .from("campus_memberships")
        .select(
          "user_id, role, specialization, availability_status, departments(name), profiles:user_id!inner(id, full_name, email)"
        )
        .eq("campus_id", session.campus.id)
        .eq("is_active", true)
        .eq("role", "TECHNICIAN"),
      supabase
        .from("work_orders")
        .select("technician_id, status, issues(sla_due_at)")
        .eq("campus_id", session.campus.id)
        .in("status", ["PENDING_ACCEPTANCE", "ACCEPTED", "IN_PROGRESS"]),
    ]);

    const workloadMap = new Map<string, { active: number; overdue: number }>();
    for (const wo of openWos ?? []) {
      const row = wo as unknown as {
        technician_id: string;
        issues?: { sla_due_at: string | null } | null;
      };
      const cur = workloadMap.get(row.technician_id) ?? { active: 0, overdue: 0 };
      cur.active += 1;
      if (row.issues?.sla_due_at && new Date(row.issues.sla_due_at) < now) {
        cur.overdue += 1;
      }
      workloadMap.set(row.technician_id, cur);
    }

    technicians = (staffRows ?? [])
      .map((r) => {
        const row = r as unknown as {
          specialization: string | null;
          availability_status: string | null;
          departments?: { name: string } | null;
          profiles?: { id: string; full_name: string; email: string } | null;
        };
        if (!row.profiles) return null;
        const wl = workloadMap.get(row.profiles.id) ?? { active: 0, overdue: 0 };
        return {
          id: row.profiles.id,
          full_name: row.profiles.full_name,
          email: row.profiles.email,
          specialization: row.specialization ?? null,
          availability_status: row.availability_status ?? "UNSPECIFIED",
          department_name: row.departments?.name ?? null,
          active_count: wl.active,
          overdue_count: wl.overdue,
        };
      })
      .filter((t): t is NonNullable<typeof t> => Boolean(t));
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
