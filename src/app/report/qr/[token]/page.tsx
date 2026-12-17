import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { requireSessionContext } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface QrReportPageProps {
  params: Promise<{ token: string }>;
}

async function QrReportResolver({ params }: QrReportPageProps) {
  const { token } = await params;
  const session = await requireSessionContext(
    undefined,
    `/login?next=${encodeURIComponent(`/report/qr/${token}`)}`
  );
  const supabase = await createSupabaseServerClient();

  if (!supabase || !/^[0-9a-f-]{36}$/i.test(token)) {
    return (
      <div className="mx-auto max-w-md py-16 px-4">
        <Card>
          <CardHeader>
            <CardTitle>Invalid QR Identifier</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm text-muted-foreground">
            <p>The scanned QR token is malformed or unrecognized.</p>
            <Link href="/issues/new" className="text-emerald-500 hover:underline">
              Select location manually →
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  const [{ data: asset }, { data: location }] = await Promise.all([
    supabase
      .from("assets")
      .select("id, location_id")
      .eq("campus_id", session.campus.id)
      .eq("qr_token", token)
      .maybeSingle(),
    supabase
      .from("locations")
      .select("id")
      .eq("campus_id", session.campus.id)
      .eq("qr_token", token)
      .maybeSingle(),
  ]);

  if (asset) {
    redirect(`/issues/new?locationId=${asset.location_id}&assetId=${asset.id}`);
  }

  if (location) {
    redirect(`/issues/new?locationId=${location.id}`);
  }

  return (
    <div className="mx-auto max-w-md py-16 px-4">
      <Card>
        <CardHeader>
          <CardTitle>Location or Asset Not Found</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm text-muted-foreground">
          <p>
            This QR code does not belong to an active location or asset in {session.campus.name}.
          </p>
          <Link href="/issues/new" className="text-emerald-500 hover:underline">
            Continue with manual location selection →
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}

export default function QrReportPage(props: QrReportPageProps) {
  return (
    <Suspense fallback={<div className="p-12 text-center text-sm">Resolving QR tag…</div>}>
      <QrReportResolver params={props.params} />
    </Suspense>
  );
}
