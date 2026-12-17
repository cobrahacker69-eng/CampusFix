"use client";

import * as React from "react";
import { Download, QrCode } from "lucide-react";

export function QrDownloadCard({
  token,
  label,
}: {
  token: string;
  label: string;
}) {
  const [dataUrl, setDataUrl] = React.useState<string | null>(null);
  const [targetUrl, setTargetUrl] = React.useState<string>("");

  React.useEffect(() => {
    fetch(`/api/qr?token=${encodeURIComponent(token)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data) {
          setDataUrl(data.dataUrl);
          setTargetUrl(data.targetUrl);
        }
      })
      .catch(() => undefined);
  }, [token]);

  return (
    <div className="flex flex-col items-center rounded-xl border border-border bg-card p-4 text-center">
      <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold">
        <QrCode className="h-4 w-4 text-emerald-500" />
        <span>{label}</span>
      </div>
      {dataUrl ? (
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
        <p className="mt-2 max-w-[220px] truncate font-mono text-[10px] text-muted-foreground">
          {targetUrl}
        </p>
      )}
      <div className="mt-3 flex gap-2">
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
      </div>
    </div>
  );
}
