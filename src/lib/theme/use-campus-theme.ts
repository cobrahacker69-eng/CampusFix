"use client";

import * as React from "react";
import { useTheme } from "next-themes";
import { toast } from "sonner";
import type { UserPreferences } from "@/types/domain";

export type ThemeChoice = "light" | "dark" | "system";

// Module-level sequence & per-user guard so rapid clicks and stale server renders
// never clobber a newer local theme selection across AppShell and SettingsClient.
let globalThemeSeq = 0;
const lastLocalThemeByUser = new Map<string, { theme: ThemeChoice; seq: number }>();
const initializedUsers = new Set<string>();

export function useCampusTheme(userId: string, preferences: UserPreferences) {
  const { theme, resolvedTheme, setTheme } = useTheme();

  // Initialize from DB preference at most once per user session, unless the user
  // already made a local choice on this device.
  React.useEffect(() => {
    if (!userId || initializedUsers.has(userId)) return;
    initializedUsers.add(userId);

    const localOverride = lastLocalThemeByUser.get(userId);
    if (localOverride) {
      setTheme(localOverride.theme);
      return;
    }

    try {
      const storedUserTheme = window.localStorage.getItem(`cf_theme_user_${userId}`);
      if (
        storedUserTheme === "light" ||
        storedUserTheme === "dark" ||
        storedUserTheme === "system"
      ) {
        setTheme(storedUserTheme);
        return;
      }
    } catch {
      // Ignore storage access errors
    }

    if (preferences?.theme) {
      setTheme(preferences.theme);
    }
  }, [userId, preferences?.theme, setTheme]);

  const applyTheme = React.useCallback(
    (nextTheme: ThemeChoice, overridePrefs?: UserPreferences) => {
      const seq = ++globalThemeSeq;
      lastLocalThemeByUser.set(userId, { theme: nextTheme, seq });

      try {
        window.localStorage.setItem(`cf_theme_user_${userId}`, nextTheme);
      } catch {
        // Ignore storage quota errors
      }

      // 1. Instant synchronous DOM + next-themes update (<10ms)
      setTheme(nextTheme);

      // 2. Async background sync to Supabase (never blocks UI, never calls router.refresh)
      const payloadPrefs = { ...(overridePrefs ?? preferences), theme: nextTheme };
      void fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        keepalive: true,
        body: JSON.stringify({
          kind: "preferences",
          data: payloadPrefs,
        }),
      })
        .then(async (res) => {
          // Ignore stale failures if a newer theme click already happened
          if (lastLocalThemeByUser.get(userId)?.seq !== seq) return;
          if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            toast.error(
              err.error
                ? `Theme switched locally, but sync failed: ${err.error}`
                : "Theme switched locally, but failed to save preference to your account."
            );
          }
        })
        .catch(() => {
          if (lastLocalThemeByUser.get(userId)?.seq !== seq) return;
          toast.error("Theme switched locally, but network sync failed.");
        });
    },
    [userId, preferences, setTheme]
  );

  const cycleTheme = React.useCallback(() => {
    const current = (theme as ThemeChoice | undefined) ?? "dark";
    const next: ThemeChoice =
      current === "dark" ? "light" : current === "light" ? "system" : "dark";
    applyTheme(next);
  }, [theme, applyTheme]);

  const currentTheme: ThemeChoice =
    theme === "light" || theme === "dark" || theme === "system"
      ? theme
      : preferences?.theme ?? "dark";

  return {
    theme: currentTheme,
    resolvedTheme,
    applyTheme,
    cycleTheme,
  };
}
