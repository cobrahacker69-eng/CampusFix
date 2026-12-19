"use client";

import * as React from "react";
import { ArrowRight, LogOut, RefreshCw, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { broadcastAuthChange } from "@/lib/auth/session-sync";

export function ActiveSessionCard({
  fullName,
  email,
  campusName,
  role,
  nextPath,
}: {
  fullName: string;
  email: string;
  campusName: string;
  role: string;
  nextPath: string;
}) {
  const [busy, setBusy] = React.useState<"switch" | "signout" | null>(null);
  const [dismissed, setDismissed] = React.useState(false);

  if (dismissed) return null;

  const clearSession = async (mode: "switch" | "signout") => {
    setBusy(mode);
    try {
      const supabase = getSupabaseBrowserClient();
      if (supabase) {
        await supabase.auth.signOut({ scope: "local" }).catch(() => {});
      }
      await fetch("/api/auth/logout", { method: "POST" });
      broadcastAuthChange("SIGNED_OUT", null);
      setDismissed(true);
      window.location.replace("/login");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="mb-4 rounded-2xl border border-emerald-500/40 bg-emerald-950/30 p-4 text-slate-100 shadow-lg">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
            Active Session Detected
          </p>
          <p className="mt-1 text-sm font-semibold text-white">{fullName}</p>
          <p className="text-xs text-slate-300">{email}</p>
        </div>
        <Badge variant="default" className="shrink-0">
          <ShieldCheck className="h-3 w-3" />
          {role}
        </Badge>
      </div>
      <p className="mt-2 text-xs text-slate-300">
        Active Campus: <strong className="text-white">{campusName}</strong>
      </p>
      <p className="mt-1 text-[11px] text-slate-400">
        Tabs within the same browser profile share one session. Use separate browser profiles or
        incognito windows to operate multiple accounts simultaneously.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          onClick={() => window.location.assign(nextPath)}
          className="bg-emerald-600 text-white hover:bg-emerald-500"
        >
          Continue to Dashboard
          <ArrowRight className="h-3.5 w-3.5" />
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={busy !== null}
          onClick={() => void clearSession("switch")}
          className="border-slate-700 bg-slate-900/70 text-slate-200 hover:bg-slate-800"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          {busy === "switch" ? "Clearing…" : "Switch Account"}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={busy !== null}
          onClick={() => void clearSession("signout")}
          className="border-slate-700 bg-slate-900/70 text-slate-200 hover:bg-slate-800"
        >
          <LogOut className="h-3.5 w-3.5" />
          {busy === "signout" ? "Signing Out…" : "Sign Out"}
        </Button>
      </div>
    </div>
  );
}
