"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Eye,
  EyeOff,
  GraduationCap,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  Wrench,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/input";
import { TabsList } from "@/components/ui/tabs";
import { getPublicEnv } from "@/lib/env";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { sanitizeNextPath } from "@/lib/security/sanitize";
import {
  forgotPasswordSchema,
  signInSchema,
  signUpSchema,
  type ForgotPasswordInput,
  type SignInInput,
  type SignUpInput,
} from "@/lib/validators/auth";
import type { UserRole } from "@/types/domain";

export const CAMPUS_OPTIONS = [
  {
    slug: "msrit-bengaluru" as const,
    label: "Ramaiah Institute of Technology (MSRIT Prototype) — Default",
    institution: "Ramaiah Institute of Technology (MSRIT Prototype)",
    isDemo: false,
  },
  {
    slug: "northbridge-polytechnic" as const,
    label: "Northbridge Polytechnic University (Fictional Demo Campus)",
    institution: "Northbridge Polytechnic University",
    isDemo: true,
  },
];

export interface RolePortalMeta {
  role: UserRole;
  title: string;
  shortDesc: string;
  publicSignup: boolean;
  features: string[];
  accentClass: string;
}

export const ROLE_PORTALS: RolePortalMeta[] = [
  {
    role: "STUDENT",
    title: "Student",
    shortDesc: "Report campus issues, track live repair progress & verify fixes.",
    publicSignup: true,
    features: [
      "3-step guided & QR issue reporting",
      "MSRIT campus map & room directory",
      "Live complaint status, evidence & verification",
      "Student campus intelligence, analytics & notices",
    ],
    accentClass: "text-emerald-400",
  },
  {
    role: "ADMINISTRATOR",
    title: "Administrator",
    shortDesc: "Triage complaints, dispatch technicians & manage campus assets.",
    publicSignup: false,
    features: [
      "Priority triage queue & technician dispatch",
      "Buildings, rooms, assets, allocations & QR sheets",
      "Staff role provisioning & campus reassignment",
      "Preventive maintenance, analytics & announcements",
    ],
    accentClass: "text-teal-400",
  },
  {
    role: "TECHNICIAN",
    title: "Technician",
    shortDesc: "Execute assigned work orders and upload repair proof.",
    publicSignup: false,
    features: [
      "Assigned work order queue & SLA deadlines",
      "Accept, start & log repair progress",
      "Private repair evidence photo uploads",
      "Campus intelligence & preventive inspection schedules",
    ],
    accentClass: "text-sky-400",
  },
  {
    role: "FACULTY",
    title: "Faculty",
    shortDesc: "Monitor classroom/lab readiness and department maintenance.",
    publicSignup: false,
    features: [
      "Classroom, lab & projector fault reporting",
      "Campus map & timetable room allocation lookup",
      "Campus intelligence & facility analytics",
      "Campus announcements & verification alerts",
    ],
    accentClass: "text-violet-400",
  },
];

function RoleIcon({ role, className }: { role: UserRole; className?: string }) {
  if (role === "ADMINISTRATOR") return <ShieldCheck className={className} />;
  if (role === "TECHNICIAN") return <Wrench className={className} />;
  if (role === "FACULTY") return <BookOpen className={className} />;
  return <GraduationCap className={className} />;
}

interface AuthPanelProps {
  nextPath?: string | null;
  initialMode?: "signin" | "signup" | "forgot";
  reasonMessage?: string | null;
  selectedRole?: UserRole;
  onRoleChange?: (role: UserRole) => void;
}

interface MembershipSummary {
  id: string;
  campusId: string;
  campusSlug: string;
  campusName: string;
  role: UserRole;
}

export function AuthPanel({
  nextPath,
  initialMode = "signin",
  reasonMessage = null,
  selectedRole: controlledRole,
  onRoleChange,
}: AuthPanelProps) {
  const router = useRouter();
  const [internalRole, setInternalRole] = React.useState<UserRole>("STUDENT");
  const selectedRole = controlledRole ?? internalRole;
  const setSelectedRole = (role: UserRole) => {
    if (onRoleChange) onRoleChange(role);
    else setInternalRole(role);
    setServerError(null);
    setServerSuccess(null);
    setRoleMismatch(null);
    if (role !== "STUDENT" && mode === "signup") {
      setMode("signin");
    }
  };

  const [mode, setMode] = React.useState<"signin" | "signup" | "forgot">(initialMode);
  const [showPassword, setShowPassword] = React.useState(false);
  const [serverError, setServerError] = React.useState<string | null>(reasonMessage);
  const [serverSuccess, setServerSuccess] = React.useState<string | null>(null);
  const [oauthLoading, setOauthLoading] = React.useState(false);
  const [unconfirmedEmail, setUnconfirmedEmail] = React.useState<string | null>(null);
  const [resendingEmail, setResendingEmail] = React.useState(false);
  const [roleMismatch, setRoleMismatch] = React.useState<{
    expectedRole: UserRole;
    memberships: MembershipSummary[];
    activeCampusId: string | null;
  } | null>(null);
  const [switchingWorkspace, setSwitchingWorkspace] = React.useState(false);

  const activePortal = ROLE_PORTALS.find((r) => r.role === selectedRole) ?? ROLE_PORTALS[0];

  const friendlyAuthError = (rawMessage: string): string => {
    const lower = rawMessage.toLowerCase();
    if (lower.includes("invalid login credentials")) {
      return "Incorrect email address or password. Please verify your credentials and try again.";
    }
    if (lower.includes("email not confirmed")) {
      return "Your email address has not been verified yet. Check your inbox or resend the verification link below.";
    }
    if (lower.includes("user already registered")) {
      return "An account with this email address already exists. Sign in or reset your password instead.";
    }
    if (lower.includes("rate limit")) {
      return "Too many authentication attempts. Please wait a moment before trying again.";
    }
    return rawMessage;
  };

  const { appUrl, enableGoogleOAuth, isSupabaseConfigured } = getPublicEnv();
  const redirectTarget = sanitizeNextPath(nextPath, "/dashboard");

  const signInForm = useForm<SignInInput>({
    resolver: zodResolver(signInSchema),
    defaultValues: { email: "", password: "" },
  });

  const signUpForm = useForm<SignUpInput>({
    resolver: zodResolver(signUpSchema) as never,
    defaultValues: {
      fullName: "",
      email: "",
      campusSlug: "msrit-bengaluru",
      institution: "Ramaiah Institute of Technology (MSRIT Prototype)",
      enrollmentOrEmployeeId: "",
      academicDepartment: "",
      academicYear: "",
      contactNumber: "",
      password: "",
      confirmPassword: "",
    },
  });

  const forgotForm = useForm<ForgotPasswordInput>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: "" },
  });

  const switchMode = (nextMode: "signin" | "signup" | "forgot") => {
    if (nextMode === "signup" && selectedRole !== "STUDENT") {
      setSelectedRole("STUDENT");
    }
    setMode(nextMode);
    setServerError(null);
    setServerSuccess(null);
    setRoleMismatch(null);
  };

  const handleSignIn = async (values: SignInInput) => {
    setServerError(null);
    setServerSuccess(null);
    setUnconfirmedEmail(null);
    setRoleMismatch(null);

    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setServerError(
        "Supabase authentication is not configured in this environment. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY."
      );
      return;
    }

    const { error } = await supabase.auth.signInWithPassword({
      email: values.email,
      password: values.password,
    });

    if (error) {
      if (error.message.toLowerCase().includes("email not confirmed")) {
        setUnconfirmedEmail(values.email);
      }
      setServerError(friendlyAuthError(error.message));
      return;
    }

    // Validate actual Supabase membership & role against selected workspace
    try {
      const mRes = await fetch("/api/auth/memberships");
      if (mRes.ok) {
        const mJson = (await mRes.json()) as {
          activeCampusId: string | null;
          memberships: MembershipSummary[];
        };
        const activeMem =
          mJson.memberships.find((m) => m.campusId === mJson.activeCampusId) ??
          mJson.memberships[0];

        if (activeMem && activeMem.role !== selectedRole) {
          const matchingCampus = mJson.memberships.find((m) => m.role === selectedRole);
          if (matchingCampus) {
            await fetch("/api/campus/switch", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ campusId: matchingCampus.campusId }),
            });
          } else if (mJson.memberships.length > 0) {
            setRoleMismatch({
              expectedRole: selectedRole,
              memberships: mJson.memberships,
              activeCampusId: mJson.activeCampusId,
            });
            return;
          }
        }
      }
    } catch {
      // Fall through to normal server-side session verification
    }

    toast.success("Signed in successfully");
    router.push(redirectTarget);
    router.refresh();
  };

  const handleContinueAuthorized = async (campusId: string) => {
    setSwitchingWorkspace(true);
    try {
      await fetch("/api/campus/switch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ campusId }),
      });
      router.push(redirectTarget);
      router.refresh();
    } finally {
      setSwitchingWorkspace(false);
    }
  };

  const handleSignOutMismatch = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setRoleMismatch(null);
    signInForm.reset();
  };

  const handleResendConfirmation = async () => {
    if (!unconfirmedEmail) return;
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;
    setResendingEmail(true);
    try {
      const callbackUrl = new URL("/auth/callback", window.location.origin || appUrl);
      callbackUrl.searchParams.set("next", redirectTarget);
      const { error } = await supabase.auth.resend({
        type: "signup",
        email: unconfirmedEmail,
        options: { emailRedirectTo: callbackUrl.toString() },
      });
      if (error) {
        setServerError(friendlyAuthError(error.message));
      } else {
        setServerError(null);
        setServerSuccess(`Verification email resent to ${unconfirmedEmail}. Check your inbox.`);
      }
    } finally {
      setResendingEmail(false);
    }
  };

  const handleSignUp = async (values: SignUpInput) => {
    setServerError(null);
    setServerSuccess(null);
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setServerError(
        "Supabase authentication is not configured in this environment. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY."
      );
      return;
    }

    const chosenCampus =
      CAMPUS_OPTIONS.find((c) => c.slug === values.campusSlug) ?? CAMPUS_OPTIONS[0];
    const callbackUrl = new URL("/auth/callback", window.location.origin || appUrl);
    callbackUrl.searchParams.set("next", redirectTarget);

    const { data, error } = await supabase.auth.signUp({
      email: values.email,
      password: values.password,
      options: {
        emailRedirectTo: callbackUrl.toString(),
        data: {
          full_name: values.fullName,
          campus_slug: chosenCampus.slug,
          institution: chosenCampus.institution,
          enrollment_or_employee_id: values.enrollmentOrEmployeeId,
          academic_department: values.academicDepartment,
          academic_year: values.academicYear || null,
          contact_number: values.contactNumber || null,
        },
      },
    });

    if (error) {
      setServerError(friendlyAuthError(error.message));
      return;
    }

    if (data.session) {
      toast.success("Account created. Welcome to CampusFix.");
      router.push(redirectTarget);
      router.refresh();
      return;
    }

    setServerSuccess(
      `Student account registered for ${chosenCampus.institution}. Check your email inbox for the verification link before signing in.`
    );
    signUpForm.reset({
      fullName: "",
      email: "",
      campusSlug: chosenCampus.slug,
      institution: chosenCampus.institution,
      enrollmentOrEmployeeId: "",
      academicDepartment: "",
      academicYear: "",
      contactNumber: "",
      password: "",
      confirmPassword: "",
    });
  };

  const handleForgotPassword = async (values: ForgotPasswordInput) => {
    setServerError(null);
    setServerSuccess(null);
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setServerError(
        "Supabase authentication is not configured in this environment. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY."
      );
      return;
    }

    const resetRedirect = new URL("/auth/callback", window.location.origin || appUrl);
    resetRedirect.searchParams.set("next", "/auth/reset-password");

    const { error } = await supabase.auth.resetPasswordForEmail(values.email, {
      redirectTo: resetRedirect.toString(),
    });

    if (error) {
      setServerError(error.message);
      return;
    }

    setServerSuccess(
      "If an account exists for that email address, a password reset link has been sent."
    );
  };

  const handleGoogleOAuth = async () => {
    setServerError(null);
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setServerError("Supabase authentication is not configured.");
      return;
    }
    setOauthLoading(true);
    const callbackUrl = new URL("/auth/callback", window.location.origin || appUrl);
    callbackUrl.searchParams.set("next", redirectTarget);

    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: callbackUrl.toString() },
    });

    if (error) {
      setServerError(error.message);
      setOauthLoading(false);
    }
  };

  return (
    <div
      id="auth-portal-card"
      className="w-full rounded-2xl border border-slate-700/80 bg-slate-900/90 p-6 text-slate-100 shadow-2xl shadow-slate-950/60 backdrop-blur-md"
    >
      {/* 4-Role Workspace Selector */}
      <div className="mb-4">
        <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          Select Workspace Role
        </p>
        <div
          role="tablist"
          aria-label="Workspace role selector"
          className="grid grid-cols-2 gap-1.5 sm:grid-cols-4"
        >
          {ROLE_PORTALS.map((portal) => {
            const selected = portal.role === selectedRole;
            return (
              <button
                key={portal.role}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setSelectedRole(portal.role)}
                className={`flex items-center justify-center gap-1.5 rounded-lg border px-2 py-2 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 cursor-pointer ${
                  selected
                    ? "border-emerald-500/60 bg-emerald-500/15 text-emerald-200"
                    : "border-slate-800 bg-slate-950/60 text-slate-400 hover:border-slate-700 hover:text-slate-200"
                }`}
              >
                <RoleIcon role={portal.role} className={`h-3.5 w-3.5 ${portal.accentClass}`} />
                <span>{portal.title}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="mb-4 flex items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-white">
            {mode === "signin"
              ? `Sign in to CampusFix — ${activePortal.title}`
              : mode === "signup"
                ? "Create Student Account"
                : "Reset your password"}
          </h2>
          <p className="text-xs text-slate-400">
            {mode === "signin"
              ? activePortal.shortDesc
              : mode === "signup"
                ? "Public registration defaults to MSRIT (Prototype) with Student access."
                : "Receive a secure password recovery link via email."}
          </p>
        </div>
        <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-300">
          <ShieldCheck className="h-3.5 w-3.5" />
          RLS Protected
        </span>
      </div>

      {mode !== "forgot" && (
        <TabsList
          value={mode}
          onValueChange={(v) => switchMode(v as "signin" | "signup")}
          items={
            activePortal.publicSignup
              ? [
                  { value: "signin", label: "Sign In" },
                  { value: "signup", label: "Create Account" },
                ]
              : [{ value: "signin", label: `${activePortal.title} Sign In` }]
          }
          className="mb-4 border-slate-800 bg-slate-950/70"
        />
      )}

      {!activePortal.publicSignup && mode === "signin" && !roleMismatch && (
        <div className="mb-4 rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2 text-[11px] text-slate-300">
          <strong className="text-white">{activePortal.title}</strong> accounts are provisioned or
          approved by an authorized Campus Administrator. Need a student account?{" "}
          <button
            type="button"
            onClick={() => {
              setSelectedRole("STUDENT");
              setMode("signup");
            }}
            className="font-medium text-emerald-400 hover:underline cursor-pointer"
          >
            Register as Student
          </button>
          .
        </div>
      )}

      {!isSupabaseConfigured && (
        <div
          role="status"
          className="mb-4 flex items-start gap-2.5 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
          <span>
            Environment awaiting Supabase credentials (
            <code className="font-mono">NEXT_PUBLIC_SUPABASE_URL</code> &amp;{" "}
            <code className="font-mono">NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY</code>).
          </span>
        </div>
      )}

      {roleMismatch && (
        <div
          role="status"
          className="mb-4 space-y-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs text-amber-100"
        >
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            <div>
              <p className="font-semibold text-white">Workspace Role Mismatch</p>
              <p className="mt-1 text-amber-100/90">
                You selected <strong>{roleMismatch.expectedRole}</strong>, but your authenticated
                account is authorized for:
              </p>
            </div>
          </div>
          <div className="space-y-1.5">
            {roleMismatch.memberships.map((m) => (
              <Button
                key={m.id}
                type="button"
                size="sm"
                disabled={switchingWorkspace}
                onClick={() => void handleContinueAuthorized(m.campusId)}
                className="w-full justify-between bg-emerald-600 text-white hover:bg-emerald-500"
              >
                <span>
                  Continue as {m.role} · {m.campusName}
                </span>
                <span>→</span>
              </Button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => void handleSignOutMismatch()}
            className="text-[11px] text-slate-300 hover:text-white hover:underline cursor-pointer"
          >
            Sign out and use another account
          </button>
        </div>
      )}

      {serverError && (
        <div
          role="alert"
          className="mb-4 space-y-2 rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-200"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
            <span>{serverError}</span>
          </div>
          {unconfirmedEmail && (
            <button
              type="button"
              disabled={resendingEmail}
              onClick={handleResendConfirmation}
              className="ml-6 text-xs font-medium text-emerald-400 hover:underline cursor-pointer"
            >
              {resendingEmail ? "Resending verification email…" : "Resend confirmation email"}
            </button>
          )}
        </div>
      )}

      {serverSuccess && (
        <div
          role="status"
          className="mb-4 flex items-start gap-2.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-200"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
          <span>{serverSuccess}</span>
        </div>
      )}

      {mode === "signin" && !roleMismatch && (
        <form onSubmit={signInForm.handleSubmit(handleSignIn)} className="space-y-3.5" noValidate>
          <div className="space-y-1.5">
            <Label htmlFor="signin-email" className="text-slate-200">
              Email address
            </Label>
            <div className="relative">
              <Mail className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-slate-400" />
              <Input
                id="signin-email"
                type="email"
                autoComplete="email"
                placeholder="you@university.edu"
                className="border-slate-700 bg-slate-950/70 pl-9 text-white placeholder:text-slate-500"
                {...signInForm.register("email")}
              />
            </div>
            {signInForm.formState.errors.email && (
              <p className="text-xs text-red-400">
                {signInForm.formState.errors.email.message}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="signin-password" className="text-slate-200">
                Password
              </Label>
              <button
                type="button"
                onClick={() => switchMode("forgot")}
                className="text-xs text-emerald-400 hover:text-emerald-300 hover:underline cursor-pointer"
              >
                Forgot password?
              </button>
            </div>
            <div className="relative">
              <Lock className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-slate-400" />
              <Input
                id="signin-password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                placeholder="Enter your password"
                className="border-slate-700 bg-slate-950/70 pr-10 pl-9 text-white placeholder:text-slate-500"
                {...signInForm.register("password")}
              />
              <button
                type="button"
                aria-label={showPassword ? "Hide password" : "Show password"}
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute top-2.5 right-2.5 rounded p-1 text-slate-400 hover:text-slate-200 cursor-pointer"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {signInForm.formState.errors.password && (
              <p className="text-xs text-red-400">
                {signInForm.formState.errors.password.message}
              </p>
            )}
          </div>

          <Button
            type="submit"
            className="w-full bg-emerald-600 text-white hover:bg-emerald-500"
            disabled={signInForm.formState.isSubmitting}
          >
            {signInForm.formState.isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
            Sign In as {activePortal.title}
          </Button>

          {enableGoogleOAuth && (
            <>
              <div className="relative my-3 flex items-center">
                <div className="grow border-t border-slate-800" />
                <span className="mx-3 text-[11px] uppercase tracking-wider text-slate-500">
                  or
                </span>
                <div className="grow border-t border-slate-800" />
              </div>
              <Button
                type="button"
                variant="outline"
                onClick={handleGoogleOAuth}
                disabled={oauthLoading}
                className="w-full border-slate-700 bg-slate-950/50 text-slate-100 hover:bg-slate-800"
              >
                {oauthLoading ? "Redirecting…" : "Continue with Google"}
              </Button>
            </>
          )}
        </form>
      )}

      {mode === "signup" && activePortal.publicSignup && (
        <form onSubmit={signUpForm.handleSubmit(handleSignUp)} className="space-y-3" noValidate>
          <div className="space-y-1">
            <Label htmlFor="signup-campus" className="text-xs text-slate-200">
              Select Campus *
            </Label>
            <Select
              id="signup-campus"
              className="h-9 border-slate-700 bg-slate-950/70 text-xs text-white"
              {...signUpForm.register("campusSlug")}
            >
              {CAMPUS_OPTIONS.map((c) => (
                <option key={c.slug} value={c.slug}>
                  {c.label}
                </option>
              ))}
            </Select>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="signup-name" className="text-xs text-slate-200">
                Full name *
              </Label>
              <Input
                id="signup-name"
                placeholder="Aarav Mehta"
                className="h-9 border-slate-700 bg-slate-950/70 text-sm text-white placeholder:text-slate-500"
                {...signUpForm.register("fullName")}
              />
              {signUpForm.formState.errors.fullName && (
                <p className="text-[11px] text-red-400">
                  {signUpForm.formState.errors.fullName.message}
                </p>
              )}
            </div>
            <div className="space-y-1">
              <Label htmlFor="signup-email" className="text-xs text-slate-200">
                Institutional email *
              </Label>
              <Input
                id="signup-email"
                type="email"
                placeholder="aarav@msrit.edu"
                className="h-9 border-slate-700 bg-slate-950/70 text-sm text-white placeholder:text-slate-500"
                {...signUpForm.register("email")}
              />
              {signUpForm.formState.errors.email && (
                <p className="text-[11px] text-red-400">
                  {signUpForm.formState.errors.email.message}
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="signup-id" className="text-xs text-slate-200">
                Enrollment / USN ID *
              </Label>
              <Input
                id="signup-id"
                placeholder="1MS23CS001"
                className="h-9 border-slate-700 bg-slate-950/70 text-sm text-white placeholder:text-slate-500"
                {...signUpForm.register("enrollmentOrEmployeeId")}
              />
              {signUpForm.formState.errors.enrollmentOrEmployeeId && (
                <p className="text-[11px] text-red-400">
                  {signUpForm.formState.errors.enrollmentOrEmployeeId.message}
                </p>
              )}
            </div>
            <div className="space-y-1">
              <Label htmlFor="signup-dept" className="text-xs text-slate-200">
                Department *
              </Label>
              <Input
                id="signup-dept"
                placeholder="Computer Science & Engineering"
                className="h-9 border-slate-700 bg-slate-950/70 text-sm text-white placeholder:text-slate-500"
                {...signUpForm.register("academicDepartment")}
              />
              {signUpForm.formState.errors.academicDepartment && (
                <p className="text-[11px] text-red-400">
                  {signUpForm.formState.errors.academicDepartment.message}
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="signup-year" className="text-xs text-slate-200">
                Academic year
              </Label>
              <Input
                id="signup-year"
                placeholder="Year 3"
                className="h-9 border-slate-700 bg-slate-950/70 text-sm text-white placeholder:text-slate-500"
                {...signUpForm.register("academicYear")}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="signup-phone" className="text-xs text-slate-200">
                Contact number (optional)
              </Label>
              <Input
                id="signup-phone"
                type="tel"
                placeholder="+91 98000 00000"
                className="h-9 border-slate-700 bg-slate-950/70 text-sm text-white placeholder:text-slate-500"
                {...signUpForm.register("contactNumber")}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="signup-password" className="text-xs text-slate-200">
                Password *
              </Label>
              <Input
                id="signup-password"
                type="password"
                autoComplete="new-password"
                placeholder="Min 8 chars, upper/lower/num"
                className="h-9 border-slate-700 bg-slate-950/70 text-sm text-white placeholder:text-slate-500"
                {...signUpForm.register("password")}
              />
              {signUpForm.formState.errors.password && (
                <p className="text-[11px] text-red-400">
                  {signUpForm.formState.errors.password.message}
                </p>
              )}
            </div>
            <div className="space-y-1">
              <Label htmlFor="signup-confirm" className="text-xs text-slate-200">
                Confirm password *
              </Label>
              <Input
                id="signup-confirm"
                type="password"
                autoComplete="new-password"
                placeholder="Re-enter password"
                className="h-9 border-slate-700 bg-slate-950/70 text-sm text-white placeholder:text-slate-500"
                {...signUpForm.register("confirmPassword")}
              />
              {signUpForm.formState.errors.confirmPassword && (
                <p className="text-[11px] text-red-400">
                  {signUpForm.formState.errors.confirmPassword.message}
                </p>
              )}
            </div>
          </div>

          <p className="rounded-md border border-slate-800 bg-slate-950/60 px-2.5 py-1.5 text-[11px] text-slate-400">
            Public registration creates a <strong className="text-slate-200">Student</strong> account
            on your selected campus. Faculty, Technician, and Administrator roles are provisioned by
            campus administrators.
          </p>

          <Button
            type="submit"
            className="w-full bg-emerald-600 text-white hover:bg-emerald-500"
            disabled={signUpForm.formState.isSubmitting}
          >
            {signUpForm.formState.isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
            Create Student Account
          </Button>
        </form>
      )}

      {mode === "forgot" && (
        <form
          onSubmit={forgotForm.handleSubmit(handleForgotPassword)}
          className="space-y-3.5"
          noValidate
        >
          <div className="space-y-1.5">
            <Label htmlFor="forgot-email" className="text-slate-200">
              Account email address
            </Label>
            <Input
              id="forgot-email"
              type="email"
              placeholder="you@university.edu"
              className="border-slate-700 bg-slate-950/70 text-white placeholder:text-slate-500"
              {...forgotForm.register("email")}
            />
            {forgotForm.formState.errors.email && (
              <p className="text-xs text-red-400">{forgotForm.formState.errors.email.message}</p>
            )}
          </div>

          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => switchMode("signin")}
              className="border-slate-700 bg-slate-950/50 text-slate-200 hover:bg-slate-800"
            >
              Back
            </Button>
            <Button
              type="submit"
              className="flex-1 bg-emerald-600 text-white hover:bg-emerald-500"
              disabled={forgotForm.formState.isSubmitting}
            >
              {forgotForm.formState.isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Send Reset Link
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
