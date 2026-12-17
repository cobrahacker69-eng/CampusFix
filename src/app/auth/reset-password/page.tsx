"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, CheckCircle2, Loader2, Lock } from "lucide-react";
import { toast } from "sonner";
import { CampusFixLogo } from "@/components/brand/campusfix-logo";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { resetPasswordSchema, type ResetPasswordInput } from "@/lib/validators/auth";

export default function ResetPasswordPage() {
  const router = useRouter();
  const [error, setError] = React.useState<string | null>(null);
  const [done, setDone] = React.useState(false);

  const form = useForm<ResetPasswordInput>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { password: "", confirmPassword: "" },
  });

  const onSubmit = async (values: ResetPasswordInput) => {
    setError(null);
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setError("Supabase authentication is not configured.");
      return;
    }

    const { error: updateErr } = await supabase.auth.updateUser({
      password: values.password,
    });

    if (updateErr) {
      setError(updateErr.message);
      return;
    }

    setDone(true);
    toast.success("Password updated successfully");
    setTimeout(() => {
      router.push("/dashboard");
      router.refresh();
    }, 1200);
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#070d19] px-4 py-12 text-slate-100">
      <div className="mb-8">
        <Link href="/">
          <CampusFixLogo size="lg" showTagline />
        </Link>
      </div>
      <div className="w-full max-w-md rounded-2xl border border-slate-700/80 bg-slate-900/90 p-6 shadow-2xl">
        <h1 className="text-lg font-semibold text-white">Set a new password</h1>
        <p className="mt-1 text-xs text-slate-400">
          Choose a strong password containing uppercase, lowercase, and numeric characters.
        </p>

        {error && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2 rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-200"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
            <span>{error}</span>
          </div>
        )}

        {done ? (
          <div className="mt-4 flex items-start gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-200">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
            <span>Password updated. Redirecting to your dashboard…</span>
          </div>
        ) : (
          <form onSubmit={form.handleSubmit(onSubmit)} className="mt-5 space-y-4" noValidate>
            <div className="space-y-1.5">
              <Label htmlFor="reset-password" className="text-slate-200">
                New password
              </Label>
              <div className="relative">
                <Lock className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-slate-400" />
                <Input
                  id="reset-password"
                  type="password"
                  className="border-slate-700 bg-slate-950/70 pl-9 text-white"
                  {...form.register("password")}
                />
              </div>
              {form.formState.errors.password && (
                <p className="text-xs text-red-400">{form.formState.errors.password.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="reset-confirm" className="text-slate-200">
                Confirm new password
              </Label>
              <Input
                id="reset-confirm"
                type="password"
                className="border-slate-700 bg-slate-950/70 text-white"
                {...form.register("confirmPassword")}
              />
              {form.formState.errors.confirmPassword && (
                <p className="text-xs text-red-400">
                  {form.formState.errors.confirmPassword.message}
                </p>
              )}
            </div>

            <Button
              type="submit"
              className="w-full"
              disabled={form.formState.isSubmitting}
            >
              {form.formState.isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Update Password
            </Button>
          </form>
        )}
      </div>
    </div>
  );
}
