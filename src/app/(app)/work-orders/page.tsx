import { Suspense } from "react";
import { requireSessionContext } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { WorkOrdersClient, type WorkOrderRow } from "@/components/work-orders/work-orders-client";
import { Skeleton } from "@/components/ui/primitives";

async function WorkOrdersContent() {
  const session = await requireSessionContext(["TECHNICIAN", "ADMINISTRATOR"]);
  const supabase = await createSupabaseServerClient();

  if (!supabase) {
    return <p className="text-sm text-muted-foreground">Supabase is not configured.</p>;
  }

  let query = supabase
    .from("work_orders")
    .select(
      "id, status, technician_id, repair_notes, created_at, accepted_at, completed_at, profiles:technician_id(full_name, email), issues(id, reference_code, title, priority, status, sla_due_at, floor_label, buildings(name), locations(room_code, name))"
    )
    .eq("campus_id", session.campus.id)
    .order("created_at", { ascending: false });

  if (session.role !== "ADMINISTRATOR") {
    query = query.eq("technician_id", session.user.id);
  }

  const { data } = await query;

  return (
    <WorkOrdersClient
      initialOrders={(data ?? []) as unknown as WorkOrderRow[]}
      role={session.role}
    />
  );
}

export default function WorkOrdersPage() {
  return (
    <Suspense fallback={<Skeleton className="h-[460px] w-full" />}>
      <WorkOrdersContent />
    </Suspense>
  );
}
