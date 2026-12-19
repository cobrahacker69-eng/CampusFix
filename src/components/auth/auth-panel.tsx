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
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { TabsList } from "@/components/ui/tabs";
import { getPublicEnv } from "@/lib/env";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { broadcastAuthChange } from "@/lib/auth/session-sync";
import { getTrustedClientOrigin } from "@/lib/auth/origin";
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
  allowRequestAccess: boolean;
  features: string[];
  accentClass: string;
}

export const ROLE_PORTALS: RolePortalMeta[] = [
  {
    role: "STUDENT",
    title: "Student",
    shortDesc: "Report campus faults, track repair updates, and confirm completed fixes.",
    publicSignup: true,
    allowRequestAccess: false,
    features: [
      "Guided 3-step & QR room reporting",
      "MSRIT campus map & room directory",
      "Live complaint tracking & status timeline",
      "Campus notices, safety alerts & analytics",
    ],
    accentClass: "text-emerald-400",
  },
  {
    role: "ADMINISTRATOR",
    title: "Administrator",
    shortDesc: "Restricted platform owner control center for campus maintenance & approvals.",
    publicSignup: false,
    allowRequestAccess: false,
    features: [
      "Priority triage queue & technician dispatch",
      "Buildings, rooms, assets, allocations & QR tags",
      "Staff roles & access request approvals",
      "Repair verification, archival & analytics",
    ],
    accentClass: "text-teal-400",
  },
  {
    role: "TECHNICIAN",
    title: "Technician",
    shortDesc: "Accept assigned work orders, update repair progress, and upload completion photos.",
    publicSignup: false,
    allowRequestAccess: true,
    features: [
      "Assigned repair queue & SLA deadlines",
      "Accept, start & complete work orders",
      "Private repair evidence photo uploads",
      "Preventive inspection & campus map routing",
    ],
    accentClass: "text-sky-400",
  },
  {
    role: "FACULTY",
    title: "Faculty",
    shortDesc: "Report classroom or lab issues and monitor department facility readiness.",
    publicSignup: false,
    allowRequestAccess: true,
    features: [
      "Classroom, lab & AV fault reporting",
      "Campus map & timetable room allocations",
      "Department facility analytics & health",
      "Campus notices & repair status alerts",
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
  initialMode?: "signin" | "signup" | "forgot" | "request";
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

interface AccessRequestItem {
  id: string;
  requested_role: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  review_notes: string | null;
  created_at: string;
  campuses?: { name: string } | null;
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
  const authAttemptRef = React.useRef(0);

  const [mode, setMode] = React.useState<"signin" | "signup" | "forgot" | "request">(initialMode);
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
  const [cooldownSeconds, setCooldownSeconds] = React.useState(0);
  const loadingReqRef = React.useRef(false);

  React.useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const t = setTimeout(() => setCooldownSeconds((s) => Math.max(0, s - 1)), 1000);
    return () => clearTimeout(t);
  }, [cooldownSeconds]);

  // Verified session state for Request Access tab
  const [verifiedEmail, setVerifiedEmail] = React.useState<string | null>(null);
  const [myRequests, setMyRequests] = React.useState<AccessRequestItem[]>([]);
  const [reqCampusSlug, setReqCampusSlug] = React.useState<"msrit-bengaluru" | "northbridge-polytechnic">("msrit-bengaluru");
  const [reqFullName, setReqFullName] = React.useState("");
  const [reqEmail, setReqEmail] = React.useState("");
  const [reqIdentifier, setReqIdentifier] = React.useState("");
  const [reqDepartment, setReqDepartment] = React.useState("");
  const [reqDesignation, setReqDesignation] = React.useState("");
  const [reqSpecialization, setReqSpecialization] = React.useState("");
  const [reqJustification, setReqJustification] = React.useState("");
  const [reqPassword, setReqPassword] = React.useState("");
  const [reqConfirmPassword, setReqConfirmPassword] = React.useState("");
  const [reqSubmitting, setReqSubmitting] = React.useState(false);

  const activePortal = ROLE_PORTALS.find((r) => r.role === selectedRole) ?? ROLE_PORTALS[0];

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

  const resetAllFormStates = React.useCallback(
    (nextMode: "signin" | "signup" | "forgot" | "request" = "signin") => {
      authAttemptRef.current += 1;
      signInForm.reset({ email: "", password: "" });
      signUpForm.reset({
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
      });
      forgotForm.reset({ email: "" });
      setReqFullName("");
      setReqEmail("");
      setReqIdentifier("");
      setReqDepartment("");
      setReqDesignation("");
      setReqSpecialization("");
      setReqJustification("");
      setReqPassword("");
      setReqConfirmPassword("");
      setShowPassword(false);
      setServerError(null);
      setServerSuccess(null);
      setUnconfirmedEmail(null);
      setRoleMismatch(null);
      setMode(nextMode);
    },
    [signInForm, signUpForm, forgotForm]
  );

  // Sync external role changes cleanly and reset all form states immediately
  const prevRoleRef = React.useRef<UserRole>(selectedRole);
  React.useEffect(() => {
    if (prevRoleRef.current !== selectedRole) {
      prevRoleRef.current = selectedRole;
      authAttemptRef.current += 1;
      signInForm.reset({ email: "", password: "" });
      signUpForm.reset({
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
      });
      forgotForm.reset({ email: "" });
    }
  }, [selectedRole, signInForm, signUpForm, forgotForm]);

  const handleRoleSelect = (role: UserRole) => {
    if (role === selectedRole) return;
    resetAllFormStates("signin");
    if (onRoleChange) onRoleChange(role);
    else setInternalRole(role);
  };

  const loadAccessRequestContext = React.useCallback(async () => {
    if (loadingReqRef.current) return;
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;
    loadingReqRef.current = true;
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.user?.email) {
        setVerifiedEmail(null);
        setMyRequests([]);
        return;
      }
      setVerifiedEmail(session.user.email);
      const res = await fetch("/api/auth/access-requests", { cache: "no-store" });
      if (res.ok) {
        const json = (await res.json()) as { requests?: AccessRequestItem[] };
        setMyRequests(json.requests ?? []);
      }
    } finally {
      loadingReqRef.current = false;
    }
  }, []);

  React.useEffect(() => {
    if (mode !== "request") return;
    void loadAccessRequestContext();
  }, [mode, loadAccessRequestContext]);

  const friendlyAuthError = (
    err: { message?: string; code?: string; status?: number } | string
  ): string => {
    const rawMessage = typeof err === "string" ? err : (err.message ?? "Authentication failed.");
    const code = typeof err === "string" ? "" : (err.code ?? "").toLowerCase();
    const status = typeof err === "string" ? undefined : err.status;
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
    if (
      code === "over_email_send_rate_limit" ||
      lower.includes("email rate limit")
    ) {
      setCooldownSeconds((prev) => Math.max(prev, 60));
      return "Email verification rate limit reached (HTTP 429 · over_email_send_rate_limit). Supabase's built-in mailer allows 2 emails/hour on the free tier without custom SMTP. Wait for the cooldown timer or configure custom SMTP in Supabase Auth.";
    }
    if (status === 429 || code === "over_request_rate_limit" || lower.includes("rate limit")) {
      setCooldownSeconds((prev) => Math.max(prev, 30));
      return "Authentication request rate limit reached (HTTP 429). Please wait for the cooldown timer before trying again.";
    }
    return rawMessage;
  };

  const switchMode = (nextMode: "signin" | "signup" | "forgot" | "request") => {
    authAttemptRef.current += 1;
    setMode(nextMode);
    setServerError(null);
    setServerSuccess(null);
    setRoleMismatch(null);
  };

  const handleSignIn = async (values: SignInInput) => {
    const attemptId = ++authAttemptRef.current;
    setServerError(null);
    setServerSuccess(null);
    setUnconfirmedEmail(null);
    setRoleMismatch(null);

    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setServerError("Supabase authentication is not configured in this environment.");
      return;
    }

    const { error } = await supabase.auth.signInWithPassword({
      email: values.email,
      password: values.password,
    });

    if (authAttemptRef.current !== attemptId) return; // Ignore stale response after role switch

    if (error) {
      if (error.message.toLowerCase().includes("email not confirmed")) {
        setUnconfirmedEmail(values.email);
      }
      setServerError(friendlyAuthError(error));
      return;
    }

    try {
      const mRes = await fetch("/api/auth/memberships");
      if (authAttemptRef.current !== attemptId) return;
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
            if (selectedRole === "TECHNICIAN" || selectedRole === "FACULTY") {
              const reqRes = await fetch("/api/auth/access-requests", { cache: "no-store" });
              if (reqRes.ok) {
                const reqJson = (await reqRes.json()) as { requests?: AccessRequestItem[] };
                const hasRoleReq = (reqJson.requests ?? []).some(
                  (r) => r.requested_role === selectedRole
                );
                if (hasRoleReq) {
                  broadcastAuthChange("SIGNED_IN", null);
                  window.location.replace("/auth/pending-approval");
                  return;
                }
              }
            }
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
      // Proceed to server-verified session redirect
    }

    if (authAttemptRef.current !== attemptId) return;
    toast.success("Signed in successfully");
    broadcastAuthChange("SIGNED_IN", null);
    window.location.replace(redirectTarget);
  };

  const handleContinueAuthorized = async (campusId: string) => {
    setSwitchingWorkspace(true);
    try {
      await fetch("/api/campus/switch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ campusId }),
      });
      broadcastAuthChange("SIGNED_IN", null);
      window.location.replace(redirectTarget);
    } finally {
      setSwitchingWorkspace(false);
    }
  };

  const handleSignOutMismatch = async () => {
    const supabase = getSupabaseBrowserClient();
    if (supabase) {
      await supabase.auth.signOut({ scope: "local" }).catch(() => {});
    }
    await fetch("/api/auth/logout", { method: "POST" });
    broadcastAuthChange("SIGNED_OUT", null);
    setRoleMismatch(null);
    setVerifiedEmail(null);
    signInForm.reset({ email: "", password: "" });
  };

  const handleResendConfirmation = async () => {
    if (!unconfirmedEmail || cooldownSeconds > 0) return;
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;
    setResendingEmail(true);
    try {
      const origin = getTrustedClientOrigin(appUrl);
      const callbackUrl = new URL("/auth/callback", origin);
      callbackUrl.searchParams.set(
        "next",
        selectedRole === "TECHNICIAN" || selectedRole === "FACULTY"
          ? "/auth/pending-approval"
          : redirectTarget
      );
      const { error } = await supabase.auth.resend({
        type: "signup",
        email: unconfirmedEmail,
        options: { emailRedirectTo: callbackUrl.toString() },
      });
      if (error) {
        setServerError(friendlyAuthError(error));
      } else {
        setServerError(null);
        setServerSuccess(`Verification email resent to ${unconfirmedEmail}. Check your inbox.`);
      }
    } finally {
      setResendingEmail(false);
    }
  };

  const handleSignUp = async (values: SignUpInput) => {
    if (cooldownSeconds > 0) {
      setServerError(`Please wait ${cooldownSeconds}s before submitting another registration.`);
      return;
    }
    const attemptId = ++authAttemptRef.current;
    setServerError(null);
    setServerSuccess(null);
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setServerError("Supabase authentication is not configured in this environment.");
      return;
    }

    const chosenCampus =
      CAMPUS_OPTIONS.find((c) => c.slug === values.campusSlug) ?? CAMPUS_OPTIONS[0];
    const callbackUrl = new URL("/auth/callback", getTrustedClientOrigin(appUrl));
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

    if (authAttemptRef.current !== attemptId) return;

    if (error) {
      setServerError(friendlyAuthError(error));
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

  const handleRoleRegisterAndRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedRole !== "TECHNICIAN" && selectedRole !== "FACULTY") return;
    if (reqSubmitting || cooldownSeconds > 0) return;
    const attemptId = ++authAttemptRef.current;
    setServerError(null);
    setServerSuccess(null);

    if (reqFullName.trim().length < 2) {
      setServerError("Enter your full name (at least 2 characters).");
      return;
    }
    if (!reqEmail.trim().includes("@")) {
      setServerError("Enter a valid institutional email address.");
      return;
    }
    if (reqIdentifier.trim().length < 2) {
      setServerError("Employee / institutional ID is required.");
      return;
    }
    if (selectedRole === "FACULTY" && reqDepartment.trim().length < 2) {
      setServerError("Academic department is required for Faculty registration.");
      return;
    }
    if (selectedRole === "FACULTY" && reqDesignation.trim().length < 2) {
      setServerError("Academic designation is required for Faculty registration.");
      return;
    }
    if (selectedRole === "TECHNICIAN" && reqSpecialization.trim().length < 2) {
      setServerError("Maintenance specialization is required for Technician registration.");
      return;
    }
    if (reqJustification.trim().length < 10) {
      setServerError("Provide a brief justification (at least 10 characters).");
      return;
    }
    if (!/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/.test(reqPassword)) {
      setServerError("Password must be at least 8 characters with uppercase, lowercase, and a number.");
      return;
    }
    if (reqPassword !== reqConfirmPassword) {
      setServerError("Passwords do not match.");
      return;
    }

    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setServerError("Supabase authentication is not configured in this environment.");
      return;
    }

    setReqSubmitting(true);
    try {
      const chosenCampus =
        CAMPUS_OPTIONS.find((c) => c.slug === reqCampusSlug) ?? CAMPUS_OPTIONS[0];
      const callbackUrl = new URL("/auth/callback", getTrustedClientOrigin(appUrl));
      callbackUrl.searchParams.set("next", "/auth/pending-approval");

      const { data, error } = await supabase.auth.signUp({
        email: reqEmail.trim(),
        password: reqPassword,
        options: {
          emailRedirectTo: callbackUrl.toString(),
          data: {
            full_name: reqFullName.trim(),
            campus_slug: chosenCampus.slug,
            institution: chosenCampus.institution,
            enrollment_or_employee_id: reqIdentifier.trim(),
            academic_department: reqDepartment.trim() || null,
            pending_access_request: {
              campusSlug: chosenCampus.slug,
              requestedRole: selectedRole,
              identifier: reqIdentifier.trim(),
              department: reqDepartment.trim() || null,
              designation: selectedRole === "FACULTY" ? reqDesignation.trim() || null : null,
              specialization:
                selectedRole === "TECHNICIAN" ? reqSpecialization.trim() || null : null,
              justification: reqJustification.trim(),
            },
          },
        },
      });

      if (authAttemptRef.current !== attemptId) return;
      if (error) {
        setServerError(friendlyAuthError(error));
        return;
      }

      if (data.session) {
        await fetch("/api/auth/access-requests", { cache: "no-store" });
        broadcastAuthChange("SIGNED_IN", data.user?.id ?? null);
        window.location.replace("/auth/pending-approval");
        return;
      }

      setServerSuccess(
        `Your ${activePortal.title} account has been registered for ${chosenCampus.institution}. Check your email inbox to verify your address—your pending ${activePortal.title} access request will be submitted automatically upon verification.`
      );
      setReqFullName("");
      setReqEmail("");
      setReqIdentifier("");
      setReqDepartment("");
      setReqDesignation("");
      setReqSpecialization("");
      setReqJustification("");
      setReqPassword("");
      setReqConfirmPassword("");
    } finally {
      if (authAttemptRef.current === attemptId) {
        setReqSubmitting(false);
      }
    }
  };

  const handleSubmitAccessRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedRole === "STUDENT") return;
    const attemptId = ++authAttemptRef.current;
    setServerError(null);
    setServerSuccess(null);
    setReqSubmitting(true);
    try {
      const res = await fetch("/api/auth/access-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          campusSlug: reqCampusSlug,
          requestedRole: selectedRole,
          identifier: reqIdentifier,
          department: reqDepartment || null,
          designation: reqDesignation || null,
          specialization: reqSpecialization || null,
          justification: reqJustification,
        }),
      });
      const json = await res.json();
      if (authAttemptRef.current !== attemptId) return;
      if (!res.ok) {
        setServerError(json.error ?? "Could not submit access request.");
        return;
      }
      setServerSuccess(
        `Your ${activePortal.title} access request is now PENDING review by a campus administrator.`
      );
      setReqFullName("");
      setReqEmail("");
      setReqIdentifier("");
      setReqDepartment("");
      setReqDesignation("");
      setReqSpecialization("");
      setReqJustification("");
      setReqPassword("");
      setReqConfirmPassword("");
      await loadAccessRequestContext();
    } finally {
      if (authAttemptRef.current === attemptId) {
        setReqSubmitting(false);
      }
    }
  };

  const handleForgotPassword = async (values: ForgotPasswordInput) => {
    const attemptId = ++authAttemptRef.current;
    setServerError(null);
    setServerSuccess(null);
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setServerError("Supabase authentication is not configured.");
      return;
    }

    const resetRedirect = new URL("/auth/callback", getTrustedClientOrigin(appUrl));
    resetRedirect.searchParams.set("next", "/auth/reset-password");

    const { error } = await supabase.auth.resetPasswordForEmail(values.email, {
      redirectTo: resetRedirect.toString(),
    });

    if (authAttemptRef.current !== attemptId) return;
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
                onClick={() => handleRoleSelect(portal.role)}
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
                : mode === "request"
                  ? `Request ${activePortal.title} Access`
                  : "Reset your password"}
          </h2>
          <p className="text-xs text-slate-400">
            {mode === "signin"
              ? activePortal.shortDesc
              : mode === "signup"
                ? "Register for MSRIT (Prototype) or Northbridge Demo with email verification."
                : mode === "request"
                  ? "Register and request access; approved by the campus administrator."
                  : "Receive a secure password recovery link via email."}
          </p>
        </div>
        <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-300">
          <ShieldCheck className="h-3.5 w-3.5" />
          Protected
        </span>
      </div>

      {mode !== "forgot" && (
        <TabsList
          value={mode}
          onValueChange={(v) => switchMode(v as "signin" | "signup" | "request")}
          items={
            activePortal.publicSignup
              ? [
                  { value: "signin", label: "Sign In" },
                  { value: "signup", label: "Create Account" },
                ]
              : activePortal.allowRequestAccess
                ? [
                    { value: "signin", label: "Sign In" },
                    { value: "request", label: "Request Access" },
                  ]
                : [{ value: "signin", label: "Owner Sign In" }]
          }
          className="mb-4 border-slate-800 bg-slate-950/70"
        />
      )}

      {selectedRole === "ADMINISTRATOR" && mode === "signin" && (
        <div className="mb-4 rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2 text-[11px] text-slate-300">
          Administrator access is restricted strictly to the authorized platform owner. Public
          registration and administrator access requests are disabled.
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
                You selected <strong>{roleMismatch.expectedRole}</strong>, but your verified
                account is currently authorized for:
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
          {activePortal.allowRequestAccess && (
            <button
              type="button"
              onClick={() => {
                setRoleMismatch(null);
                switchMode("request");
              }}
              className="block text-[11px] font-medium text-emerald-300 hover:underline cursor-pointer"
            >
              Request {activePortal.title} access with this account →
            </button>
          )}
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
            <div className="space-y-1">
              <span>{serverError}</span>
              {cooldownSeconds > 0 && (
                <p className="font-mono text-[11px] text-amber-300">
                  Retry available in {cooldownSeconds}s
                </p>
              )}
            </div>
          </div>
          {unconfirmedEmail && (
            <button
              type="button"
              disabled={resendingEmail || cooldownSeconds > 0}
              onClick={handleResendConfirmation}
              className="ml-6 text-xs font-medium text-emerald-400 hover:underline cursor-pointer disabled:opacity-50"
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
        <form
          onSubmit={(e) => void signInForm.handleSubmit(handleSignIn)(e)}
          className="space-y-3.5"
          noValidate
        >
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
              <p className="text-xs text-red-400">{signInForm.formState.errors.email.message}</p>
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
                <span className="mx-3 text-[11px] uppercase tracking-wider text-slate-500">or</span>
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
        <form
          onSubmit={(e) => void signUpForm.handleSubmit(handleSignUp)(e)}
          className="space-y-3"
          noValidate
        >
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

      {mode === "request" && activePortal.allowRequestAccess && (
        <div className="space-y-3.5">
          {!verifiedEmail ? (
            <form onSubmit={handleRoleRegisterAndRequest} className="space-y-3">
              <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-100">
                Register your <strong>{activePortal.title}</strong> account below. After email
                verification, your request enters <strong>PENDING</strong> status until approved by
                the Campus Administrator.
              </div>

              <div className="space-y-1">
                <Label htmlFor="reg-role-campus" className="text-xs text-slate-200">
                  Target Campus *
                </Label>
                <Select
                  id="reg-role-campus"
                  value={reqCampusSlug}
                  onChange={(e) =>
                    setReqCampusSlug(
                      e.target.value as "msrit-bengaluru" | "northbridge-polytechnic"
                    )
                  }
                  className="h-9 border-slate-700 bg-slate-950/70 text-xs text-white"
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
                  <Label htmlFor="reg-role-name" className="text-xs text-slate-200">
                    Full Name *
                  </Label>
                  <Input
                    id="reg-role-name"
                    value={reqFullName}
                    onChange={(e) => setReqFullName(e.target.value)}
                    placeholder={selectedRole === "TECHNICIAN" ? "Rohit Sharma" : "Dr. Meera Nair"}
                    className="h-9 border-slate-700 bg-slate-950/70 text-sm text-white placeholder:text-slate-500"
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="reg-role-email" className="text-xs text-slate-200">
                    Institutional Email *
                  </Label>
                  <Input
                    id="reg-role-email"
                    type="email"
                    value={reqEmail}
                    onChange={(e) => setReqEmail(e.target.value)}
                    placeholder="name@msrit.edu"
                    className="h-9 border-slate-700 bg-slate-950/70 text-sm text-white placeholder:text-slate-500"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="reg-role-id" className="text-xs text-slate-200">
                    Employee ID *
                  </Label>
                  <Input
                    id="reg-role-id"
                    value={reqIdentifier}
                    onChange={(e) => setReqIdentifier(e.target.value)}
                    placeholder={selectedRole === "TECHNICIAN" ? "EMP-TECH-01" : "FAC-CSE-01"}
                    className="h-9 border-slate-700 bg-slate-950/70 text-sm text-white placeholder:text-slate-500"
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="reg-role-dept" className="text-xs text-slate-200">
                    Department {selectedRole === "FACULTY" ? "*" : "(optional)"}
                  </Label>
                  <Input
                    id="reg-role-dept"
                    value={reqDepartment}
                    onChange={(e) => setReqDepartment(e.target.value)}
                    placeholder={
                      selectedRole === "TECHNICIAN"
                        ? "Facilities & Maintenance"
                        : "Computer Science & Engineering"
                    }
                    className="h-9 border-slate-700 bg-slate-950/70 text-sm text-white placeholder:text-slate-500"
                    required={selectedRole === "FACULTY"}
                  />
                </div>
              </div>

              {selectedRole === "TECHNICIAN" ? (
                <div className="space-y-1">
                  <Label htmlFor="reg-role-spec" className="text-xs text-slate-200">
                    Maintenance Specialization *
                  </Label>
                  <Input
                    id="reg-role-spec"
                    value={reqSpecialization}
                    onChange={(e) => setReqSpecialization(e.target.value)}
                    placeholder="Electrical, HVAC, Plumbing, IT / AV"
                    className="h-9 border-slate-700 bg-slate-950/70 text-sm text-white placeholder:text-slate-500"
                    required
                  />
                </div>
              ) : (
                <div className="space-y-1">
                  <Label htmlFor="reg-role-desig" className="text-xs text-slate-200">
                    Academic Designation *
                  </Label>
                  <Input
                    id="reg-role-desig"
                    value={reqDesignation}
                    onChange={(e) => setReqDesignation(e.target.value)}
                    placeholder="Assistant Professor / Lab Coordinator"
                    className="h-9 border-slate-700 bg-slate-950/70 text-sm text-white placeholder:text-slate-500"
                    required
                  />
                </div>
              )}

              <div className="space-y-1">
                <Label htmlFor="reg-role-just" className="text-xs text-slate-200">
                  Access Justification *
                </Label>
                <Input
                  id="reg-role-just"
                  value={reqJustification}
                  onChange={(e) => setReqJustification(e.target.value)}
                  placeholder={`Describe your ${activePortal.title.toLowerCase()} responsibilities on campus`}
                  className="h-9 border-slate-700 bg-slate-950/70 text-sm text-white placeholder:text-slate-500"
                  required
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="reg-role-pw" className="text-xs text-slate-200">
                    Password *
                  </Label>
                  <Input
                    id="reg-role-pw"
                    type="password"
                    autoComplete="new-password"
                    value={reqPassword}
                    onChange={(e) => setReqPassword(e.target.value)}
                    placeholder="Min 8 chars, upper/lower/num"
                    className="h-9 border-slate-700 bg-slate-950/70 text-sm text-white placeholder:text-slate-500"
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="reg-role-pw2" className="text-xs text-slate-200">
                    Confirm Password *
                  </Label>
                  <Input
                    id="reg-role-pw2"
                    type="password"
                    autoComplete="new-password"
                    value={reqConfirmPassword}
                    onChange={(e) => setReqConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                    className="h-9 border-slate-700 bg-slate-950/70 text-sm text-white placeholder:text-slate-500"
                    required
                  />
                </div>
              </div>

              <Button
                type="submit"
                disabled={reqSubmitting}
                className="w-full bg-emerald-600 text-white hover:bg-emerald-500"
              >
                {reqSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
                Register &amp; Request {activePortal.title} Access
              </Button>

              <div className="text-center">
                <button
                  type="button"
                  onClick={() => switchMode("signin")}
                  className="text-xs text-emerald-400 hover:underline cursor-pointer"
                >
                  Already have a verified account? Sign in instead
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleSubmitAccessRequest} className="space-y-3">
              <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-[11px] text-emerald-200">
                Signed in as <strong>{verifiedEmail}</strong>. Submitting a{" "}
                <strong>{activePortal.title}</strong> request does not grant immediate access until
                approved.
              </div>

              <div className="space-y-1">
                <Label htmlFor="req-campus" className="text-xs text-slate-200">
                  Target Campus *
                </Label>
                <Select
                  id="req-campus"
                  value={reqCampusSlug}
                  onChange={(e) =>
                    setReqCampusSlug(
                      e.target.value as "msrit-bengaluru" | "northbridge-polytechnic"
                    )
                  }
                  className="h-9 border-slate-700 bg-slate-950/70 text-xs text-white"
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
                  <Label htmlFor="req-id" className="text-xs text-slate-200">
                    Employee / Institutional ID *
                  </Label>
                  <Input
                    id="req-id"
                    required
                    value={reqIdentifier}
                    onChange={(e) => setReqIdentifier(e.target.value)}
                    placeholder="EMP-2026-041"
                    className="h-9 border-slate-700 bg-slate-950/70 text-sm text-white"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="req-dept" className="text-xs text-slate-200">
                    Department {selectedRole === "FACULTY" ? "*" : "(Optional)"}
                  </Label>
                  <Input
                    id="req-dept"
                    required={selectedRole === "FACULTY"}
                    value={reqDepartment}
                    onChange={(e) => setReqDepartment(e.target.value)}
                    placeholder="e.g., AI & Data Science / Electrical"
                    className="h-9 border-slate-700 bg-slate-950/70 text-sm text-white"
                  />
                </div>
              </div>

              {selectedRole === "TECHNICIAN" ? (
                <div className="space-y-1">
                  <Label htmlFor="req-spec" className="text-xs text-slate-200">
                    Maintenance Specialization *
                  </Label>
                  <Input
                    id="req-spec"
                    required
                    value={reqSpecialization}
                    onChange={(e) => setReqSpecialization(e.target.value)}
                    placeholder="e.g., Electrical, HVAC, Projectors & AV"
                    className="h-9 border-slate-700 bg-slate-950/70 text-sm text-white"
                  />
                </div>
              ) : (
                <div className="space-y-1">
                  <Label htmlFor="req-desig" className="text-xs text-slate-200">
                    Designation *
                  </Label>
                  <Input
                    id="req-desig"
                    required
                    value={reqDesignation}
                    onChange={(e) => setReqDesignation(e.target.value)}
                    placeholder={
                      selectedRole === "ADMINISTRATOR"
                        ? "e.g., Estate Officer / Maintenance Lead"
                        : "e.g., Assistant Professor"
                    }
                    className="h-9 border-slate-700 bg-slate-950/70 text-sm text-white"
                  />
                </div>
              )}

              <div className="space-y-1">
                <Label htmlFor="req-just" className="text-xs text-slate-200">
                  Justification *
                </Label>
                <Textarea
                  id="req-just"
                  required
                  rows={2}
                  value={reqJustification}
                  onChange={(e) => setReqJustification(e.target.value)}
                  placeholder="Briefly explain your operational role on this campus…"
                  className="border-slate-700 bg-slate-950/70 text-xs text-white"
                />
              </div>

              <Button
                type="submit"
                disabled={reqSubmitting}
                className="w-full bg-emerald-600 text-white hover:bg-emerald-500"
              >
                {reqSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
                Submit {activePortal.title} Access Request
              </Button>
            </form>
          )}

          {myRequests.length > 0 && (
            <div className="space-y-1.5 border-t border-slate-800 pt-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Your Access Request Status
              </p>
              {myRequests.slice(0, 3).map((r) => (
                <div
                  key={r.id}
                  className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/60 px-2.5 py-1.5 text-[11px]"
                >
                  <span>
                    {r.requested_role} {r.campuses?.name ? `· ${r.campuses.name}` : ""}
                  </span>
                  <Badge
                    variant={
                      r.status === "APPROVED"
                        ? "default"
                        : r.status === "REJECTED"
                          ? "danger"
                          : "warning"
                    }
                  >
                    {r.status}
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {mode === "forgot" && (
        <form
          onSubmit={(e) => void forgotForm.handleSubmit(handleForgotPassword)(e)}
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
