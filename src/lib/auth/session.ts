import "server-only";
import { cache } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type {
  Campus,
  CampusMembership,
  Profile,
  SessionContext,
  UserPreferences,
  UserRole,
} from "@/types/domain";

export const getSessionContext = cache(async (): Promise<SessionContext | null> => {
  // Ensure Next.js 16 Cache Components treats authenticated session reads as request-time
  // before Supabase GoTrueClient accesses Date.now() internally.
  await connection();

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return null;
  }

  // Fast local JWT verification via getClaims() avoids an external Auth HTTPS round-trip on every navigation;
  // falls back to getUser() when claims are unavailable. Active memberships & bans are still verified live in Postgres.
  let userId: string | null = null;
  let userEmail = "";
  let userMeta: Record<string, unknown> = {};
  let emailConfirmedAt: string | null = null;

  const { data: claimsData } = await supabase.auth.getClaims();
  const sub = claimsData?.claims?.sub;
  if (typeof sub === "string" && sub.length > 0) {
    userId = sub;
    userEmail = typeof claimsData?.claims?.email === "string" ? claimsData.claims.email : "";
    userMeta =
      (claimsData?.claims?.user_metadata as Record<string, unknown> | undefined) ?? {};
    const amr = claimsData?.claims?.user_metadata as { email_verified?: boolean } | undefined;
    emailConfirmedAt = amr?.email_verified ? "verified" : null;
  } else {
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();
    if (authError || !user) {
      return null;
    }
    userId = user.id;
    userEmail = user.email ?? "";
    userMeta = (user.user_metadata as Record<string, unknown> | undefined) ?? {};
    emailConfirmedAt = user.email_confirmed_at ?? null;
  }

  const user = {
    id: userId,
    email: userEmail,
    user_metadata: userMeta,
    email_confirmed_at: emailConfirmedAt,
  };

  const [
    { data: profile },
    { data: memberships },
    { data: prefs },
  ] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
    supabase
      .from("campus_memberships")
      .select("*, campus:campuses(*)")
      .eq("user_id", user.id)
      .eq("is_active", true)
      .order("created_at", { ascending: true }),
    supabase.from("user_preferences").select("*").eq("user_id", user.id).maybeSingle(),
  ]);

  if (!profile || !memberships || memberships.length === 0) {
    return null;
  }

  const typedMemberships = memberships as Array<CampusMembership & { campus: Campus }>;
  const preferredCampusId = (prefs as UserPreferences | null)?.active_campus_id;
  const activeMembership =
    (preferredCampusId
      ? typedMemberships.find((m) => m.campus_id === preferredCampusId)
      : undefined) ??
    typedMemberships.find((m) => m.campus?.slug === "msrit-bengaluru") ??
    typedMemberships[0];

  if (!activeMembership?.campus) {
    return null;
  }

  const [
    { data: notifRows },
    { count: unreadCount },
    avatarResult,
  ] = await Promise.all([
    supabase
      .from("notifications")
      .select("id, type, title, body, link_url, is_read, created_at")
      .eq("user_id", user.id)
      .eq("campus_id", activeMembership.campus.id)
      .order("created_at", { ascending: false })
      .limit(8),
    supabase
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id)
      .eq("campus_id", activeMembership.campus.id)
      .eq("is_read", false),
    profile.avatar_path
      ? supabase.storage
          .from("profile-avatars")
          .createSignedUrl(profile.avatar_path, 3600)
      : Promise.resolve({ data: null }),
  ]);

  const avatarUrl: string | null = avatarResult?.data?.signedUrl ?? null;

  const defaultPrefs: UserPreferences = {
    user_id: user.id,
    theme: "dark",
    notify_status_changes: true,
    notify_comments: true,
    notify_assignments: true,
    notify_announcements: true,
    notify_overdue: true,
  };

  return {
    user: {
      id: user.id,
      email: user.email ?? profile.email,
      emailConfirmedAt: user.email_confirmed_at ?? null,
    },
    profile: profile as Profile,
    membership: activeMembership,
    memberships: typedMemberships,
    campus: activeMembership.campus,
    role: activeMembership.role,
    preferences: (prefs as UserPreferences) ?? defaultPrefs,
    avatarUrl,
    initialNotifications: (notifRows ?? []) as SessionContext["initialNotifications"],
    initialUnreadCount: unreadCount ?? 0,
  };
});

export async function requireSessionContext(
  allowedRoles?: UserRole[],
  redirectToIfUnauth = "/login"
): Promise<SessionContext> {
  const ctx = await getSessionContext();
  if (!ctx) {
    redirect(redirectToIfUnauth);
  }

  // Prevent Technician/Faculty applicants with a PENDING access request from
  // bypassing /auth/pending-approval via their default STUDENT membership.
  if (
    ctx.role === "STUDENT" &&
    !ctx.memberships.some(
      (m) => m.role === "TECHNICIAN" || m.role === "FACULTY" || m.role === "ADMINISTRATOR"
    )
  ) {
    const supabase = await createSupabaseServerClient();
    if (supabase) {
      const { data: pendingReq } = await supabase
        .from("role_access_requests")
        .select("id")
        .eq("user_id", ctx.user.id)
        .eq("status", "PENDING")
        .in("requested_role", ["TECHNICIAN", "FACULTY"])
        .limit(1)
        .maybeSingle();
      if (pendingReq) {
        redirect("/auth/pending-approval");
      }
    }
  }

  if (allowedRoles && !allowedRoles.includes(ctx.role)) {
    redirect("/dashboard?forbidden=1");
  }
  return ctx;
}
