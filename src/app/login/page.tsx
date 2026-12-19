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
      "Select Student → Create Account for Ramaiah Institute of Technology (MSRIT), verify your email link, and open your Student Workspace directly.",
  },
  {
    role: "Administrator",
    icon: ShieldCheck,
    accent: "text-teal-400",
    steps:
      "Restricted strictly to the authorized platform owner. Public administrator registration and administrator access requests are disabled.",
  },
  {
    role: "Technician",
    icon: Wrench,
    accent: "text-sky-400",
    steps:
      "Select Technician → Request Access, register with your employee ID & maintenance specialization, verify your email, and wait for Administrator approval.",
  },
  {
    role: "Faculty",
    icon: BookOpen,
    accent: "text-violet-400",
    steps:
      "Select Faculty → Request Access, register with your employee ID, department & designation, verify your email, and wait for Administrator approval.",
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
        {session ? (
          <ActiveSessionCard
            fullName={session.profile.full_name}
            email={session.user.email}
            campusName={session.campus.name}
            role={session.role}
            nextPath={nextPath}
          />
        ) : (
          <AuthPanel
            nextPath={nextPath}
            initialMode={initialMode}
            reasonMessage={reasonMessage}
          />
        )}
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
