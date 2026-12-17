import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireSessionContext } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { QrDownloadCard } from "@/components/assets/qr-download-card";
import { ISSUE_STATUS_META, PRIORITY_META } from "@/lib/issues/constants";
import { Skeleton } from "@/components/ui/primitives";
import type { IssuePriority, IssueStatus } from "@/types/domain";

async function AssetDetailContent({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireSessionContext();
  const { id } = await params;
  const supabase = await createSupabaseServerClient();

  if (!supabase) {
    return <p className="text-sm text-muted-foreground">Supabase is not configured.</p>;
  }

  const [{ data: asset }, { data: history }] = await Promise.all([
    supabase
      .from("assets")
      .select("*, locations(room_code, name, floor_label, buildings(name, code)), issue_categories(name)")
      .eq("id", id)
      .eq("campus_id", session.campus.id)
      .maybeSingle(),
    supabase
      .from("issues")
      .select("id, reference_code, title, status, priority, created_at, resolved_at")
      .eq("asset_id", id)
      .eq("campus_id", session.campus.id)
      .order("created_at", { ascending: false })
      .limit(30),
  ]);

  if (!asset) {
    notFound();
  }

  const assetTyped = asset as unknown as {
    id: string;
    asset_tag: string;
    name: string;
    model_info: string | null;
    criticality: IssuePriority;
    status: string;
    qr_token: string;
    location_id: string;
    locations?: {
      room_code: string;
      name: string;
      floor_label: string;
      buildings?: { name: string; code: string } | null;
    } | null;
    issue_categories?: { name: string } | null;
  };

  const rows = (history ?? []) as Array<{
    id: string;
    reference_code: string;
    title: string;
    status: IssueStatus;
    priority: IssuePriority;
    created_at: string;
    resolved_at: string | null;
  }>;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-sm font-bold text-emerald-500">
              {assetTyped.asset_tag}
            </span>
            <Badge variant={PRIORITY_META[assetTyped.criticality].variant}>
              {assetTyped.criticality} Criticality
            </Badge>
            <Badge variant="secondary">{assetTyped.status}</Badge>
          </div>
          <h1 className="mt-1 text-2xl font-bold tracking-tight">{assetTyped.name}</h1>
          <p className="text-sm text-muted-foreground">
            {assetTyped.locations?.buildings?.name} · {assetTyped.locations?.room_code} (
            {assetTyped.locations?.name})
            {assetTyped.model_info ? ` · Model: ${assetTyped.model_info}` : ""}
          </p>
        </div>
        <Link
          href={`/issues/new?locationId=${assetTyped.location_id}&assetId=${assetTyped.id}`}
          className="inline-flex h-10 items-center rounded-lg bg-emerald-600 px-4 text-sm font-medium text-white hover:bg-emerald-500"
        >
          Report Issue for This Asset
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-8">
          <CardHeader>
            <CardTitle className="text-base">
              Authorized Maintenance History ({rows.length})
            </CardTitle>
            <CardDescription>
              Historical repair tickets linked directly to {assetTyped.asset_tag}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {rows.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                No maintenance issues have been logged against this asset.
              </p>
            ) : (
              rows.map((r) => (
                <Link
                  key={r.id}
                  href={`/issues/${r.id}`}
                  className="flex items-center justify-between gap-3 rounded-lg border border-border p-3 hover:bg-secondary/40"
                >
                  <div className="min-w-0">
                    <span className="font-mono text-xs text-emerald-500">{r.reference_code}</span>
                    <p className="truncate text-sm font-medium">{r.title}</p>
                    <p className="text-xs text-muted-foreground">
                      Logged {new Date(r.created_at).toLocaleDateString()}
                    </p>
                  </div>
                  <Badge variant={ISSUE_STATUS_META[r.status].variant}>
                    {ISSUE_STATUS_META[r.status].label}
                  </Badge>
                </Link>
              ))
            )}
          </CardContent>
        </Card>

        <div className="lg:col-span-4">
          <QrDownloadCard
            token={assetTyped.qr_token}
            label={`${assetTyped.asset_tag} QR Tag`}
          />
        </div>
      </div>
    </div>
  );
}

export default function AssetDetailPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<Skeleton className="h-[420px] w-full" />}>
      <AssetDetailContent params={params} />
    </Suspense>
  );
}
