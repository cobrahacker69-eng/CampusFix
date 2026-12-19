import { Suspense } from "react";
import Link from "next/link";
import { BookOpen, GraduationCap, ShieldCheck, Wrench } from "lucide-react";
import { CampusFixLogo } from "@/components/brand/campusfix-logo";
import { ActiveSessionCard } from "@/components/auth/active-session-card";
import { AuthPanel } from "@/components/auth/auth-panel";
import { getSessionContext } from "@/lib/auth/session";
import { sanitizeNextPath } from "@/lib/security/sanitize";

interface LoginPageProps {
  searchParams: Promise<{ next?: string; mode?: string; error?: string }>;
}

const REGISTRATION_GUIDE = [
  {
    role: "Student",
    icon: GraduationCap,
    accent: "text-emerald-400",
    steps:
      "Select Student → Create Account, choose MSRIT (default) or Northbridge Demo, verify your email link, and open your Student Workspace directly.",
  },
  {
    role: "Administrator",
    icon: ShieldCheck,
    accent: "text-teal-400",
    steps:
      "Sign in with a verified account, choose Administrator → Request Access with your employee ID, designation & justification, and wait for approval from an existing campus administrator.",
  },
  {
    role: "Technician",
    icon: Wrench,
    accent: "text-sky-400",
    steps:
      "Sign in with a verified account, choose Technician → Request Access with your employee ID & maintenance specialization, and access Work Orders once approved.",
  },
  {
    role: "Faculty",
    icon: BookOpen,
    accent: "text-violet-400",
    steps:
      "Sign in with a verified account, choose Faculty → Request Access with your department, employee ID & designation, and access Faculty tools once approved.",
  },
];

async function LoginContent({ searchParams }: LoginPageProps) {
  const [params, session] = await Promise.all([searchParams, getSessionContext()]);
  const nextPath = sanitizeNextPath(params.next, "/dashboard");
  const initialMode =
    params.mode === "signup" || params.mode === "forgot" || params.mode === "request"
      ? params.mode
      : "signin";
  const reasonMessage = params.error
    ? decodeURIComponent(params.error)
    : params.next && !session
      ? "Please sign in to access the requested CampusFix workspace."
      : null;

  return (
    <div className="grid w-full max-w-5xl grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start">
      <div className="space-y-4 lg:col-span-5">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
          <h1 className="text-lg font-bold tracking-tight text-white">
            How CampusFix Accounts Work
          </h1>
          <p className="mt-1 text-xs leading-relaxed text-slate-400">
            Choose your campus role on the right to sign in, register as a student, or request
            verified staff access.
          </p>
          <div className="mt-4 space-y-3">
            {REGISTRATION_GUIDE.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.role}
                  className="rounded-xl border border-slate-800/90 bg-slate-950/60 p-3"
                >
                  <div className="flex items-center gap-2 text-xs font-semibold text-white">
                    <Icon className={`h-4 w-4 ${item.accent}`} />
                    <span>{item.role}</span>
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-slate-400">{item.steps}</p>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div className="lg:col-span-7">
        {session && (
          <ActiveSessionCard
            fullName={session.profile.full_name}
            email={session.user.email}
            campusName={session.campus.name}
            role={session.role}
            nextPath={nextPath}
          />
        )}
        <AuthPanel
          nextPath={nextPath}
          initialMode={initialMode}
          reasonMessage={reasonMessage}
        />
      </div>
    </div>
  );
}

export default function LoginPage(props: LoginPageProps) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#070d19] px-4 py-10 text-slate-100">
      <div className="mb-8 flex flex-col items-center gap-2 text-center">
        <Link href="/">
          <CampusFixLogo size="lg" showTagline />
        </Link>
      </div>
      <Suspense
        fallback={
          <div className="h-96 w-full max-w-5xl animate-pulse rounded-2xl border border-slate-800 bg-slate-900/60" />
        }
      >
        <LoginContent searchParams={props.searchParams} />
      </Suspense>
      <p className="mt-6 text-xs text-slate-400">
        <Link href="/" className="hover:text-emerald-400">
          ← Return to CampusFix overview
        </Link>
      </p>
    </div>
  );
}
