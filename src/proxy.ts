import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getPublicEnv } from "@/lib/env";
import { sanitizeNextPath } from "@/lib/security/sanitize";

const PROTECTED_PREFIXES = [
  "/dashboard",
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

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (protectedRoute && !user) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("next", sanitizeNextPath(`${pathname}${search}`));
    return NextResponse.redirect(loginUrl);
  }

  if (pathname === "/login" && user) {
    return NextResponse.redirect(new URL("/dashboard", request.url));
  }

  return supabaseResponse;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
