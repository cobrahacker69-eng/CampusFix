"use client";

import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function AppSegmentError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center px-4 text-center">
      <AlertTriangle className="h-8 w-8 text-amber-500" />
      <h2 className="mt-3 text-lg font-semibold">Workspace Error</h2>
      <p className="mt-1 max-w-md text-sm text-muted-foreground">
        {error.message || "Unable to render this workspace view."}
      </p>
      <div className="mt-4 flex gap-2">
        <Button size="sm" onClick={reset}>
          Retry
        </Button>
        <Link
          href="/dashboard"
          className="inline-flex h-8 items-center rounded-md border border-border px-3 text-xs font-medium hover:bg-secondary"
        >
          Return to Dashboard
        </Link>
      </div>
    </div>
  );
}
