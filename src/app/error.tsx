"use client";

import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 text-center">
      <AlertTriangle className="h-10 w-10 text-amber-500" />
      <h1 className="mt-4 text-xl font-bold">Something went wrong</h1>
      <p className="mt-1 max-w-md text-sm text-muted-foreground">
        {error.message || "An unexpected application error occurred."}
      </p>
      <div className="mt-5 flex gap-3">
        <Button onClick={reset}>Try Again</Button>
        <Link
          href="/"
          className="inline-flex h-10 items-center rounded-lg border border-border px-4 text-sm font-medium hover:bg-secondary"
        >
          Go Home
        </Link>
      </div>
    </div>
  );
}
