const EXPLICIT_TRUSTED_HOSTS = new Set<string>([
  "localhost",
  "127.0.0.1",
  "campus-fix-pied.vercel.app",
]);

function isTrustedHost(hostname: string, configuredUrl?: string): boolean {
  const host = hostname.toLowerCase();
  if (EXPLICIT_TRUSTED_HOSTS.has(host)) return true;
  if (configuredUrl) {
    try {
      const configuredHost = new URL(configuredUrl).hostname.toLowerCase();
      if (host === configuredHost) return true;
    } catch {
      // Ignore malformed configured URL
    }
  }
  return false;
}

export function getTrustedClientOrigin(fallbackAppUrl: string): string {
  if (typeof window !== "undefined" && window.location?.origin) {
    try {
      const parsed = new URL(window.location.origin);
      if (
        (parsed.protocol === "http:" || parsed.protocol === "https:") &&
        isTrustedHost(parsed.hostname, fallbackAppUrl)
      ) {
        return parsed.origin;
      }
    } catch {
      // Fall back to configured app URL
    }
  }
  return fallbackAppUrl;
}

export function getTrustedServerOrigin(request: Request): string {
  const reqUrl = new URL(request.url);
  const configuredAppUrl = process.env.NEXT_PUBLIC_APP_URL;
  const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();

  if (forwardedHost && !forwardedHost.includes("/") && !forwardedHost.includes("@")) {
    const hostname = forwardedHost.split(":")[0] ?? "";
    const proto =
      forwardedProto === "http" || forwardedProto === "https"
        ? forwardedProto
        : reqUrl.protocol.replace(":", "");
    if (isTrustedHost(hostname, configuredAppUrl)) {
      return `${proto}://${forwardedHost}`;
    }
  }

  if (isTrustedHost(reqUrl.hostname, configuredAppUrl)) {
    return reqUrl.origin;
  }

  if (configuredAppUrl) {
    try {
      return new URL(configuredAppUrl).origin;
    } catch {
      // Ignore malformed env
    }
  }
  return reqUrl.origin;
}
