"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useCampusTheme, type ThemeChoice } from "@/lib/theme/use-campus-theme";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  Camera,
  Download,
  KeyRound,
  LogOut,
  Save,
  Shield,
  Trash2,
  User,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/input";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { resetPasswordSchema, type ResetPasswordInput } from "@/lib/validators/auth";
import { profileUpdateSchema, type ProfileUpdateInput } from "@/lib/validators/profile";
import type { SessionContext, UserPreferences } from "@/types/domain";

export function SettingsClient({
  session,
  activitySummary,
}: {
  session: SessionContext;
  activitySummary: {
    submittedCount: number;
    confirmedCount: number;
    openCount: number;
    totalAccountSubmitted?: number;
    totalAccountOpen?: number;
  };
}) {
  const router = useRouter();
  const { theme: activeTheme, applyTheme } = useCampusTheme(
    session.user.id,
    session.preferences
  );
  const [avatarUrl, setAvatarUrl] = React.useState<string | null>(session.avatarUrl);
  const [uploadingAvatar, setUploadingAvatar] = React.useState(false);
  const [prefs, setPrefs] = React.useState<UserPreferences>(session.preferences);
  const [savingPrefs, setSavingPrefs] = React.useState(false);
  const [sectionFilter, setSectionFilter] = React.useState<
    "all" | "profile" | "institutional" | "security" | "appearance" | "notifications" | "privacy" | "sessions"
  >("all");
  const [currentPassword, setCurrentPassword] = React.useState("");
  const [campusIdCode, setCampusIdCode] = React.useState(
    session.membership.campus_identifier ?? ""
  );
  const [campusDept, setCampusDept] = React.useState(session.membership.campus_department ?? "");
  const [campusYear, setCampusYear] = React.useState(
    session.membership.campus_academic_year ?? ""
  );
  const [savingInst, setSavingInst] = React.useState(false);

  const profileForm = useForm<ProfileUpdateInput>({
    resolver: zodResolver(profileUpdateSchema),
    defaultValues: {
      fullName: session.profile.full_name,
      academicDepartment: session.profile.academic_department ?? "",
      academicYear: session.profile.academic_year ?? "",
      contactNumber: session.profile.contact_number ?? "",
      enrollmentOrEmployeeId: session.profile.enrollment_or_employee_id ?? "",
    },
  });

  const passwordForm = useForm<ResetPasswordInput>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { password: "", confirmPassword: "" },
  });

  const onSaveProfile = async (values: ProfileUpdateInput) => {
    const res = await fetch("/api/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "profile", data: values }),
    });
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.error ?? "Failed saving profile.");
      return;
    }
    toast.success("Profile updated and persisted.");
    router.refresh();
  };

  const onSavePreferences = async (nextPrefs: UserPreferences) => {
    setPrefs(nextPrefs);
    setSavingPrefs(true);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "preferences", data: nextPrefs }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        toast.error(data.error ?? "Could not save preferences.");
        return;
      }
      toast.success("Preferences saved.");
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingAvatar(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/profile/avatar", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Avatar upload failed.");
        return;
      }
      setAvatarUrl(data.avatarUrl);
      toast.success("Profile photo updated.");
      router.refresh();
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleRemoveAvatar = async () => {
    setUploadingAvatar(true);
    try {
      const res = await fetch("/api/profile/avatar", { method: "DELETE" });
      if (!res.ok) {
        toast.error("Failed removing photo.");
        return;
      }
      setAvatarUrl(null);
      toast.success("Profile photo removed.");
      router.refresh();
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handlePasswordChange = async (values: ResetPasswordInput) => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      toast.error("Supabase is not configured.");
      return;
    }
    if (!currentPassword.trim()) {
      toast.error("Enter your current password to reauthenticate before changing password.");
      return;
    }
    const { error: reauthErr } = await supabase.auth.signInWithPassword({
      email: session.user.email,
      password: currentPassword,
    });
    if (reauthErr) {
      toast.error("Current password verification failed.");
      return;
    }
    const { error } = await supabase.auth.updateUser({ password: values.password });
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Password updated.");
    setCurrentPassword("");
    passwordForm.reset();
  };

  const onSaveInstitutional = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingInst(true);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "institutional",
          data: {
            campusIdentifier: campusIdCode,
            campusDepartment: campusDept,
            campusAcademicYear: campusYear,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Failed saving campus institutional info.");
        return;
      }
      toast.success(`Institutional details saved for ${session.campus.name}.`);
      router.refresh();
    } finally {
      setSavingInst(false);
    }
  };

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/");
    router.refresh();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Profile &amp; Account Settings</h1>
        <p className="text-sm text-muted-foreground">
          Manage your verified institutional profile, theme preferences, notification settings, and
          account security.
        </p>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {(
            [
              { key: "all", label: "All Sections" },
              { key: "profile", label: "Profile" },
              { key: "institutional", label: "Institutional" },
              { key: "security", label: "Security" },
              { key: "appearance", label: "Appearance" },
              { key: "notifications", label: "Notifications" },
              { key: "privacy", label: "Privacy & Data" },
              { key: "sessions", label: "Sessions" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setSectionFilter(tab.key)}
              className={`rounded-md border px-2.5 py-1 text-xs font-medium cursor-pointer ${
                sectionFilter === tab.key
                  ? "border-emerald-500 bg-emerald-500/15 text-emerald-500"
                  : "border-border text-muted-foreground hover:bg-secondary"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Profile + Avatar */}
        <div className="space-y-6 lg:col-span-7">
          <Card className={sectionFilter !== "all" && sectionFilter !== "institutional" ? "hidden" : ""}>
            <CardHeader>
              <CardTitle className="text-base">
                Campus-Specific Institutional Details
              </CardTitle>
              <CardDescription>
                Scoped strictly to <strong>{session.campus.name}</strong> (never overwrites other
                campuses).
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={onSaveInstitutional} className="space-y-3 text-xs">
                <div className="space-y-1">
                  <Label htmlFor="campus-ident">Campus Enrollment / Employee ID</Label>
                  <Input
                    id="campus-ident"
                    value={campusIdCode}
                    onChange={(e) => setCampusIdCode(e.target.value)}
                    placeholder="Not configured for this campus"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <Label htmlFor="campus-dept">Campus Department</Label>
                    <Input
                      id="campus-dept"
                      value={campusDept}
                      onChange={(e) => setCampusDept(e.target.value)}
                      placeholder="e.g., AI & Data Science"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="campus-year">Academic Year</Label>
                    <Input
                      id="campus-year"
                      value={campusYear}
                      onChange={(e) => setCampusYear(e.target.value)}
                      placeholder="Optional"
                    />
                  </div>
                </div>
                <Button type="submit" size="sm" disabled={savingInst}>
                  <Save className="h-3.5 w-3.5" />
                  {savingInst ? "Saving…" : "Save Campus Details"}
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card className={sectionFilter !== "all" && sectionFilter !== "profile" ? "hidden" : ""}>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <User className="h-4 w-4 text-emerald-500" />
                Personal &amp; Institutional Profile
              </CardTitle>
              <CardDescription>
                Changes persist in PostgreSQL across refreshes and subsequent sign-ins.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              {/* Avatar */}
              <div className="flex flex-wrap items-center gap-4">
                {avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={avatarUrl}
                    alt={session.profile.full_name}
                    className="h-16 w-16 rounded-full border border-border object-cover"
                  />
                ) : (
                  <div className="flex h-16 w-16 items-center justify-center rounded-full border border-border bg-emerald-500/15 text-lg font-bold text-emerald-500">
                    {session.profile.full_name.slice(0, 2).toUpperCase()}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-border px-3 text-xs font-medium hover:bg-secondary">
                    <Camera className="h-3.5 w-3.5" />
                    {uploadingAvatar ? "Uploading…" : "Upload Photo"}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleAvatarUpload}
                      disabled={uploadingAvatar}
                      className="sr-only"
                    />
                  </label>
                  {avatarUrl && (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={uploadingAvatar}
                      onClick={handleRemoveAvatar}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Remove
                    </Button>
                  )}
                </div>
              </div>

              <form onSubmit={profileForm.handleSubmit(onSaveProfile)} className="space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="prof-name">Full Name *</Label>
                    <Input id="prof-name" {...profileForm.register("fullName")} />
                    {profileForm.formState.errors.fullName && (
                      <p className="text-xs text-red-500">
                        {profileForm.formState.errors.fullName.message}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="prof-id">Enrollment / Employee ID</Label>
                    <Input id="prof-id" {...profileForm.register("enrollmentOrEmployeeId")} />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="prof-dept">Academic Department</Label>
                    <Input id="prof-dept" {...profileForm.register("academicDepartment")} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="prof-year">Academic Year</Label>
                    <Input id="prof-year" {...profileForm.register("academicYear")} />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="prof-phone">Optional Contact Number</Label>
                  <Input id="prof-phone" {...profileForm.register("contactNumber")} />
                  {profileForm.formState.errors.contactNumber && (
                    <p className="text-xs text-red-500">
                      {profileForm.formState.errors.contactNumber.message}
                    </p>
                  )}
                </div>

                <Button type="submit" disabled={profileForm.formState.isSubmitting}>
                  <Save className="h-4 w-4" />
                  {profileForm.formState.isSubmitting ? "Saving…" : "Save Profile"}
                </Button>
              </form>
            </CardContent>
          </Card>

          {/* Theme & Notification Preferences */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Appearance &amp; Notification Preferences</CardTitle>
              <CardDescription>
                Persisted to <code className="font-mono">user_preferences</code>
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="pref-theme">Color Theme</Label>
                <Select
                  id="pref-theme"
                  value={activeTheme}
                  onChange={(e) => {
                    const nextTheme = e.target.value as ThemeChoice;
                    const updated = { ...prefs, theme: nextTheme };
                    setPrefs(updated);
                    applyTheme(nextTheme, updated);
                  }}
                >
                  <option value="dark">Dark Mode</option>
                  <option value="light">Light Mode</option>
                  <option value="system">System Default</option>
                </Select>
              </div>

              <div className="space-y-2.5 pt-2 text-sm">
                {[
                  { key: "notify_status_changes", label: "Issue status & verification updates" },
                  { key: "notify_comments", label: "New comments on my issues" },
                  { key: "notify_assignments", label: "Technician work order assignments" },
                  { key: "notify_announcements", label: "Campus maintenance announcements" },
                  { key: "notify_overdue", label: "Overdue SLA escalation alerts" },
                ].map((item) => {
                  const k = item.key as keyof Pick<
                    UserPreferences,
                    | "notify_status_changes"
                    | "notify_comments"
                    | "notify_assignments"
                    | "notify_announcements"
                    | "notify_overdue"
                  >;
                  return (
                    <label key={k} className="flex items-center justify-between gap-3">
                      <span className="text-xs sm:text-sm">{item.label}</span>
                      <input
                        type="checkbox"
                        checked={prefs[k]}
                        disabled={savingPrefs}
                        onChange={(e) =>
                          void onSavePreferences({ ...prefs, [k]: e.target.checked })
                        }
                      />
                    </label>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Right: Account Summary, Security & Password */}
        <div className="space-y-6 lg:col-span-5">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Shield className="h-4 w-4 text-emerald-500" />
                Account &amp; Activity Summary
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Email</span>
                <span className="font-medium">{session.user.email}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Campus</span>
                <span className="font-medium">{session.campus.name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Assigned Role</span>
                <Badge>{session.role}</Badge>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Email Verified</span>
                <span className="font-medium">
                  {session.user.emailConfirmedAt ? "Yes" : "Pending"}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2 pt-3 text-center">
                <div className="rounded-lg bg-secondary/60 p-2.5">
                  <div className="text-base font-bold">{activitySummary.submittedCount}</div>
                  <div className="text-[11px] text-muted-foreground">Campus Reported</div>
                </div>
                <div className="rounded-lg bg-secondary/60 p-2.5">
                  <div className="text-base font-bold">{activitySummary.openCount}</div>
                  <div className="text-[11px] text-muted-foreground">Campus Active</div>
                </div>
                <div className="rounded-lg bg-secondary/60 p-2.5">
                  <div className="text-base font-bold">{activitySummary.confirmedCount}</div>
                  <div className="text-[11px] text-muted-foreground">Confirmed</div>
                </div>
              </div>
              {activitySummary.totalAccountSubmitted !== undefined && (
                <p className="text-[11px] text-muted-foreground">
                  Account-wide across all campuses:{" "}
                  <span className="font-medium text-foreground">
                    {activitySummary.totalAccountSubmitted} reported
                  </span>{" "}
                  · {activitySummary.totalAccountOpen ?? 0} active
                </p>
              )}

              <p className="pt-2 text-[11px] text-muted-foreground">
                Role and campus membership attributes are protected by PostgreSQL Row Level Security
                and can only be changed by authorized campus administrators.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <KeyRound className="h-4 w-4 text-emerald-500" />
                Change Password
              </CardTitle>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={passwordForm.handleSubmit(handlePasswordChange)}
                className="space-y-3"
              >
                <div className="space-y-1">
                  <Label htmlFor="curr-pw">Current Password (Required)</Label>
                  <Input
                    id="curr-pw"
                    type="password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Verify current password"
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="new-pw">New Password</Label>
                  <Input id="new-pw" type="password" {...passwordForm.register("password")} />
                  {passwordForm.formState.errors.password && (
                    <p className="text-xs text-red-500">
                      {passwordForm.formState.errors.password.message}
                    </p>
                  )}
                </div>
                <div className="space-y-1">
                  <Label htmlFor="confirm-pw">Confirm Password</Label>
                  <Input
                    id="confirm-pw"
                    type="password"
                    {...passwordForm.register("confirmPassword")}
                  />
                  {passwordForm.formState.errors.confirmPassword && (
                    <p className="text-xs text-red-500">
                      {passwordForm.formState.errors.confirmPassword.message}
                    </p>
                  )}
                </div>
                <Button
                  type="submit"
                  size="sm"
                  disabled={passwordForm.formState.isSubmitting}
                  className="w-full"
                >
                  Update Password
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Data Export &amp; Session</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-2">
              <a
                href="/api/profile/export"
                className="inline-flex h-9 items-center justify-center gap-2 rounded-lg border border-border px-3 text-xs font-medium hover:bg-secondary"
              >
                <Download className="h-3.5 w-3.5" />
                Download Personal Data (JSON)
              </a>
              <Button variant="destructive" size="sm" onClick={handleLogout}>
                <LogOut className="h-3.5 w-3.5" />
                Sign Out
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
