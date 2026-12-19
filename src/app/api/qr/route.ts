import { NextResponse } from "next/server";
import QRCode from "qrcode";
import { getSessionContext } from "@/lib/auth/session";
import { getPublicEnv } from "@/lib/env";

export async function GET(request: Request) {
  const ctx = await getSessionContext();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const token = searchParams.get("token")?.trim();
  const format = searchParams.get("format") === "svg" ? "svg" : "png";

  if (!token || !/^[0-9a-f-]{36}$/i.test(token)) {
    return NextResponse.json({ error: "Invalid QR token" }, { status: 400 });
  }

  const { appUrl } = getPublicEnv();
  const requestedOrigin = searchParams.get("origin")?.trim();
  const isLocalConfigured = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(appUrl);
  const isSafeOrigin =
    Boolean(requestedOrigin) &&
    /^https?:\/\/[a-zA-Z0-9.-]+(:\d{1,5})?$/.test(requestedOrigin!);
  const baseOrigin =
    isLocalConfigured && isSafeOrigin ? requestedOrigin! : appUrl.replace(/\/$/, "");
  const targetUrl = `${baseOrigin}/report/qr/${token}`;

  if (format === "svg") {
    const svg = await QRCode.toString(targetUrl, {
      type: "svg",
      width: 280,
      margin: 2,
      color: { dark: "#0f172a", light: "#ffffff" },
    });
    return new NextResponse(svg, {
      headers: {
        "Content-Type": "image/svg+xml",
        "Content-Disposition": `attachment; filename="campusfix-qr-${token.slice(0, 8)}.svg"`,
      },
    });
  }

  const dataUrl = await QRCode.toDataURL(targetUrl, {
    width: 320,
    margin: 2,
    color: { dark: "#0f172a", light: "#ffffff" },
  });

  return NextResponse.json({ targetUrl, dataUrl });
}
