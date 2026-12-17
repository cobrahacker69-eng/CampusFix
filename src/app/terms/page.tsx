import Link from "next/link";
import { CampusFixLogo } from "@/components/brand/campusfix-logo";

export const metadata = {
  title: "Terms of Use",
};

export default function TermsPage() {
  return (
    <div className="min-h-screen bg-[#070d19] text-slate-200">
      <header className="border-b border-slate-800 bg-[#070d19]/90">
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between px-4 sm:px-6">
          <Link href="/">
            <CampusFixLogo size="sm" />
          </Link>
          <Link href="/" className="text-xs text-emerald-400 hover:underline">
            Back to Home
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-4xl space-y-6 px-4 py-12 sm:px-6">
        <h1 className="text-3xl font-bold text-white">CampusFix Terms of Use</h1>

        <section className="space-y-2 rounded-xl border border-slate-800 bg-slate-900/60 p-6">
          <h2 className="text-lg font-semibold text-white">1. Authorized Scope</h2>
          <p className="text-sm leading-relaxed text-slate-300">
            CampusFix is designated strictly for reporting, tracking, and analyzing campus
            infrastructure, facilities, residential maintenance, and IT equipment issues. Do not
            submit personal grievances, academic disputes, or medical records.
          </p>
        </section>

        <section className="space-y-2 rounded-xl border border-slate-800 bg-slate-900/60 p-6">
          <h2 className="text-lg font-semibold text-white">2. Non-Emergency Notice</h2>
          <p className="text-sm leading-relaxed text-slate-300">
            CampusFix is not a 24/7 emergency dispatch service. In the event of fire, active
            electrical arcing, gas leaks, structural collapse, or medical emergencies, contact
            campus security or local emergency responders immediately using posted emergency numbers.
          </p>
        </section>

        <section className="space-y-2 rounded-xl border border-slate-800 bg-slate-900/60 p-6">
          <h2 className="text-lg font-semibold text-white">3. Account Integrity &amp; Roles</h2>
          <p className="text-sm leading-relaxed text-slate-300">
            Users must provide accurate institutional details and must not attempt to bypass role
            permissions, manipulate community confirmation counts, upload malicious files, or
            access unauthorized campus records. All privileged administrative and technician actions
            are logged in immutable audit trails.
          </p>
        </section>
      </main>
    </div>
  );
}
