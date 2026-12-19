import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getPublicEnv } from "@/lib/env";
import { sanitizeNextPath } from "@/lib/security/sanitize";

const PROTECTED_PREFIXES = [
  "/dashboard",
  "/map",
  "/announcements",
  "/issues",
  "/work-orders",
  "/intelligence",
  "/analytics",
  "/notifications",
  "/settings",
  "/admin",
  "/assets",
  "/report",
];

function isProtectedPath(pathname: string): boolean {
  return PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const response = NextResponse.next({ request });

  const { supabaseUrl, supabaseAnonKey, isSupabaseConfigured } = getPublicEnv();
  const protectedRoute = isProtectedPath(pathname);

  if (!isSupabaseConfigured) {
    if (protectedRoute) {
      const loginUrl = new URL("/login", request.url);
      loginUrl.searchParams.set("next", sanitizeNextPath(`${pathname}${search}`));
      return NextResponse.redirect(loginUrl);
    }
    return response;
  }

  const hasAuthCookie = request.cookies
    .getAll()
    .some((c) => c.name.startsWith("sb-") && c.name.includes("-auth-token"));

  if (protectedRoute && !hasAuthCookie) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("next", sanitizeNextPath(`${pathname}${search}`));
    return NextResponse.redirect(loginUrl);
  }

  let supabaseResponse = response;

  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        supabaseResponse = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options)
        );
      },
    },
  });

  // Use local JWKS verification (getClaims) in Proxy to avoid a 400ms+ eu-west-1
  // round-trip on every navigation and API call. Server Components/Actions still
  // validate via getUser() when reading sensitive data.
  const { data: claimsData, error: claimsError } = await supabase.auth.getClaims();
  const isAuthenticated = Boolean(claimsData?.claims?.sub) && !claimsError;

  if (protectedRoute && !isAuthenticated) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("next", sanitizeNextPath(`${pathname}${search}`));
    return NextResponse.redirect(loginUrl);
  }

  if (protectedRoute) {
    supabaseResponse.headers.set(
      "Cache-Control",
      "private, no-store, max-age=0, must-revalidate"
    );
  }

  return supabaseResponse;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
