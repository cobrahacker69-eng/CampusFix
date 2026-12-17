import { Suspense } from "react";
import Link from "next/link";
import { CampusFixLogo } from "@/components/brand/campusfix-logo";
import { AuthPanel } from "@/components/auth/auth-panel";
import { sanitizeNextPath } from "@/lib/security/sanitize";

interface LoginPageProps {
  searchParams: Promise<{ next?: string; mode?: string; error?: string }>;
}

async function LoginContent({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const nextPath = sanitizeNextPath(params.next, "/dashboard");
  const initialMode =
    params.mode === "signup" || params.mode === "forgot" ? params.mode : "signin";
  const reasonMessage = params.error
    ? decodeURIComponent(params.error)
    : params.next
      ? "Please sign in to access the requested CampusFix workspace."
      : null;

  return (
    <AuthPanel
      nextPath={nextPath}
      initialMode={initialMode}
      reasonMessage={reasonMessage}
    />
  );
}

export default function LoginPage(props: LoginPageProps) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#070d19] px-4 py-12 text-slate-100">
      <div className="mb-8 flex flex-col items-center gap-2 text-center">
        <Link href="/">
          <CampusFixLogo size="lg" showTagline />
        </Link>
      </div>
      <div className="w-full max-w-md">
        <Suspense
          fallback={
            <div className="h-96 w-full animate-pulse rounded-2xl border border-slate-800 bg-slate-900/60" />
          }
        >
          <LoginContent searchParams={props.searchParams} />
        </Suspense>
      </div>
      <p className="mt-6 text-xs text-slate-400">
        <Link href="/" className="hover:text-emerald-400">
          ← Return to CampusFix overview
        </Link>
      </p>
    </div>
  );
}
