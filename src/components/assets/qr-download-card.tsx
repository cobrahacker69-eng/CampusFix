"use client";

import * as React from "react";
import Link from "next/link";
import { Download, ExternalLink, Printer, QrCode } from "lucide-react";

export function QrDownloadCard({
  token,
  label,
}: {
  token: string;
  label: string;
}) {
  const [dataUrl, setDataUrl] = React.useState<string | null>(null);
  const [targetUrl, setTargetUrl] = React.useState<string>("");
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    let active = true;
    const originParam =
      typeof window !== "undefined" && window.location.origin
        ? `&origin=${encodeURIComponent(window.location.origin)}`
        : "";
    fetch(`/api/qr?token=${encodeURIComponent(token)}${originParam}`)
      .then(async (res) => {
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.error ?? "Failed to generate QR code");
        }
        return res.json();
      })
      .then((data) => {
        if (!active) return;
        setDataUrl(data.dataUrl);
        setTargetUrl(data.targetUrl);
        setError(null);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "QR generation failed");
      });
    return () => {
      active = false;
    };
  }, [token]);

  const isLocalhostUrl = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//i.test(targetUrl);

  return (
    <div className="flex flex-col items-center rounded-xl border border-border bg-card p-4 text-center">
      <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold">
        <QrCode className="h-4 w-4 text-emerald-500" />
        <span>{label}</span>
      </div>
      {error ? (
        <div className="flex h-36 w-36 items-center justify-center rounded-lg border border-destructive/40 bg-destructive/10 p-2 text-xs text-destructive">
          {error}
        </div>
      ) : dataUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={dataUrl}
          alt={`QR code for ${label}`}
          className="h-36 w-36 rounded-lg border border-border bg-white p-1"
        />
      ) : (
        <div className="h-36 w-36 animate-pulse rounded-lg bg-muted" />
      )}
      {targetUrl && (
        <p className="mt-2 max-w-[260px] truncate font-mono text-[10px] text-muted-foreground">
          {targetUrl}
        </p>
      )}
      {isLocalhostUrl && (
        <p className="mt-1 max-w-[260px] text-[10px] text-amber-500">
          Localhost links only open on this computer. Open via LAN IP or set{" "}
          <code>NEXT_PUBLIC_APP_URL</code> for mobile scanning.
        </p>
      )}
      <div className="mt-3 flex flex-wrap justify-center gap-2 no-print">
        {dataUrl && (
          <a
            href={dataUrl}
            download={`campusfix-${token.slice(0, 8)}.png`}
            className="inline-flex h-8 items-center gap-1 rounded-md border border-border px-2.5 text-xs font-medium hover:bg-secondary"
          >
            <Download className="h-3 w-3" />
            PNG
          </a>
        )}
        <a
          href={`/api/qr?token=${encodeURIComponent(token)}&format=svg`}
          download={`campusfix-${token.slice(0, 8)}.svg`}
          className="inline-flex h-8 items-center gap-1 rounded-md border border-border px-2.5 text-xs font-medium hover:bg-secondary"
        >
          <Download className="h-3 w-3" />
          SVG
        </a>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex h-8 items-center gap-1 rounded-md border border-border px-2.5 text-xs font-medium hover:bg-secondary cursor-pointer"
        >
          <Printer className="h-3 w-3" />
          Print Label
        </button>
        <Link
          href={`/report/qr/${token}`}
          className="inline-flex h-8 items-center gap-1 rounded-md bg-emerald-600 px-2.5 text-xs font-medium text-white hover:bg-emerald-500"
        >
          <ExternalLink className="h-3 w-3" />
          Test Route
        </Link>
      </div>
    </div>
  );
}
