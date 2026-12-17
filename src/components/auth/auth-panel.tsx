"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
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

interface AuthPanelProps {
  nextPath?: string | null;
  initialMode?: "signin" | "signup" | "forgot";
  reasonMessage?: string | null;
}

export function AuthPanel({
  nextPath,
  initialMode = "signin",
  reasonMessage = null,
}: AuthPanelProps) {
  const router = useRouter();
  const [mode, setMode] = React.useState<"signin" | "signup" | "forgot">(initialMode);
  const [showPassword, setShowPassword] = React.useState(false);
  const [serverError, setServerError] = React.useState<string | null>(reasonMessage);
  const [serverSuccess, setServerSuccess] = React.useState<string | null>(null);
  const [oauthLoading, setOauthLoading] = React.useState(false);
  const [unconfirmedEmail, setUnconfirmedEmail] = React.useState<string | null>(null);
  const [resendingEmail, setResendingEmail] = React.useState(false);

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
    resolver: zodResolver(signUpSchema),
    defaultValues: {
      fullName: "",
      email: "",
      institution: "Northbridge Polytechnic University",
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
    setMode(nextMode);
    setServerError(null);
    setServerSuccess(null);
  };

  const handleSignIn = async (values: SignInInput) => {
    setServerError(null);
    setServerSuccess(null);
    setUnconfirmedEmail(null);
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

    toast.success("Signed in successfully");
    router.push(redirectTarget);
    router.refresh();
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
        "Supabase authentication is not configured in this environment. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY."
      );
      return;
    }

    const callbackUrl = new URL("/auth/callback", window.location.origin || appUrl);
    callbackUrl.searchParams.set("next", redirectTarget);

    const { data, error } = await supabase.auth.signUp({
      email: values.email,
      password: values.password,
      options: {
        emailRedirectTo: callbackUrl.toString(),
        data: {
          full_name: values.fullName,
          institution: values.institution,
          enrollment_or_employee_id: values.enrollmentOrEmployeeId,
          academic_department: values.academicDepartment,
          academic_year: values.academicYear || null,
          contact_number: values.contactNumber || null,
        },
      },
    });

    if (error) {
      setServerError(error.message);
      return;
    }

    if (data.session) {
      toast.success("Account created. Welcome to CampusFix.");
      router.push(redirectTarget);
      router.refresh();
      return;
    }

    setServerSuccess(
      "Account registered. Check your email inbox for the verification link before signing in."
    );
    signUpForm.reset();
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
    <div className="w-full rounded-2xl border border-slate-700/80 bg-slate-900/90 p-6 text-slate-100 shadow-2xl shadow-slate-950/60 backdrop-blur-md">
      <div className="mb-4 flex items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-white">
            {mode === "signin"
              ? "Sign in to CampusFix"
              : mode === "signup"
                ? "Create Student Account"
                : "Reset your password"}
          </h2>
          <p className="text-xs text-slate-400">
            {mode === "signin"
              ? "Access your campus reporting and repair workspace."
              : mode === "signup"
                ? "Public registration creates a Student account."
                : "Receive a secure password recovery link via email."}
          </p>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-300">
          <ShieldCheck className="h-3.5 w-3.5" />
          RLS Protected
        </span>
      </div>

      {mode !== "forgot" && (
        <TabsList
          value={mode}
          onValueChange={(v) => switchMode(v as "signin" | "signup")}
          items={[
            { value: "signin", label: "Sign In" },
            { value: "signup", label: "Create Account" },
          ]}
          className="mb-4 border-slate-800 bg-slate-950/70"
        />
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
            <code className="font-mono">NEXT_PUBLIC_SUPABASE_ANON_KEY</code>). See{" "}
            <code className="font-mono">.env.example</code>.
          </span>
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

      {mode === "signin" && (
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
                className="text-xs font-medium text-emerald-400 hover:text-emerald-300 cursor-pointer"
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
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute top-2.5 right-2.5 rounded p-1 text-slate-400 hover:text-slate-200"
                aria-label={showPassword ? "Hide password" : "Show password"}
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
            {signInForm.formState.isSubmitting && (
              <Loader2 className="h-4 w-4 animate-spin" />
            )}
            Sign In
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

      {mode === "signup" && (
        <form onSubmit={signUpForm.handleSubmit(handleSignUp)} className="space-y-3" noValidate>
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
                placeholder="aarav@northbridge.edu"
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
              <Label htmlFor="signup-institution" className="text-xs text-slate-200">
                Institution *
              </Label>
              <Input
                id="signup-institution"
                className="h-9 border-slate-700 bg-slate-950/70 text-sm text-white placeholder:text-slate-500"
                {...signUpForm.register("institution")}
              />
              {signUpForm.formState.errors.institution && (
                <p className="text-[11px] text-red-400">
                  {signUpForm.formState.errors.institution.message}
                </p>
              )}
            </div>
            <div className="space-y-1">
              <Label htmlFor="signup-id" className="text-xs text-slate-200">
                Enrollment ID *
              </Label>
              <Input
                id="signup-id"
                placeholder="NPU-2026-0412"
                className="h-9 border-slate-700 bg-slate-950/70 text-sm text-white placeholder:text-slate-500"
                {...signUpForm.register("enrollmentOrEmployeeId")}
              />
              {signUpForm.formState.errors.enrollmentOrEmployeeId && (
                <p className="text-[11px] text-red-400">
                  {signUpForm.formState.errors.enrollmentOrEmployeeId.message}
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="space-y-1 sm:col-span-2">
              <Label htmlFor="signup-dept" className="text-xs text-slate-200">
                Academic department *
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
          </div>

          <div className="space-y-1">
            <Label htmlFor="signup-phone" className="text-xs text-slate-200">
              Contact number (optional)
            </Label>
            <Input
              id="signup-phone"
              type="tel"
              placeholder="+1 555 014 8820"
              className="h-9 border-slate-700 bg-slate-950/70 text-sm text-white placeholder:text-slate-500"
              {...signUpForm.register("contactNumber")}
            />
            {signUpForm.formState.errors.contactNumber && (
              <p className="text-[11px] text-red-400">
                {signUpForm.formState.errors.contactNumber.message}
              </p>
            )}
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
            Self-registration assigns the <strong className="text-slate-200">Student</strong>{" "}
            role. Faculty, Technician, and Administrator accounts require campus administrator
            provisioning.
          </p>

          <Button
            type="submit"
            className="w-full bg-emerald-600 text-white hover:bg-emerald-500"
            disabled={signUpForm.formState.isSubmitting}
          >
            {signUpForm.formState.isSubmitting && (
              <Loader2 className="h-4 w-4 animate-spin" />
            )}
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
              <p className="text-xs text-red-400">
                {forgotForm.formState.errors.email.message}
              </p>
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
              {forgotForm.formState.isSubmitting && (
                <Loader2 className="h-4 w-4 animate-spin" />
              )}
              Send Reset Link
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
