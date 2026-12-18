import { cn } from "@/lib/utils";

interface CampusFixLogoProps {
  className?: string;
  showWordmark?: boolean;
  showTagline?: boolean;
  size?: "sm" | "md" | "lg";
}

export function CampusFixLogo({
  className,
  showWordmark = true,
  showTagline = false,
  size = "md",
}: CampusFixLogoProps) {
  const iconDimensions =
    size === "sm" ? "h-7 w-7" : size === "lg" ? "h-10 w-10" : "h-8 w-8";
  const textSize =
    size === "sm" ? "text-base" : size === "lg" ? "text-xl" : "text-lg";

  return (
    <div className={cn("inline-flex items-center gap-2.5 select-none", className)}>
      <div
        className={cn(
          "relative flex shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-emerald-500 to-teal-600 shadow-sm shadow-emerald-950/30 ring-1 ring-emerald-400/30",
          iconDimensions
        )}
        aria-hidden="true"
      >
        <svg
          viewBox="0 0 32 32"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="h-5 w-5 text-white"
        >
          {/* Architectural campus shield + precision check/wrench node */}
          <path
            d="M16 3.5L5.5 8.2V15.4C5.5 21.85 9.98 27.62 16 29.2C22.02 27.62 26.5 21.85 26.5 15.4V8.2L16 3.5Z"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinejoin="round"
            fill="rgba(255,255,255,0.08)"
          />
          <path
            d="M11.2 16.4L14.4 19.6L21.2 12.6"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="16" cy="8.2" r="1.35" fill="currentColor" />
        </svg>
      </div>
      {showWordmark && (
        <div className="flex flex-col leading-none">
          <span className={cn("font-bold tracking-tight text-current", textSize)}>
            Campus<span className="text-emerald-400 dark:text-emerald-400">Fix</span>
          </span>
          {showTagline && (
            <span className="mt-0.5 text-[10px] font-medium tracking-wider text-muted-foreground uppercase">
              Report · Track · Resolve · Improve
            </span>
          )}
        </div>
      )}
    </div>
  );
}
