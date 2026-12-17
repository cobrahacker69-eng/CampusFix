import Link from "next/link";
import { CampusFixLogo } from "@/components/brand/campusfix-logo";

export const metadata = {
  title: "Privacy Policy",
};

export default function PrivacyPage() {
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
        <h1 className="text-3xl font-bold text-white">CampusFix Privacy Policy</h1>
        <p className="text-sm text-slate-400">
          This policy describes how CampusFix collects, stores, and protects data in accordance
          with its actual technical implementation.
        </p>

        <section className="space-y-2 rounded-xl border border-slate-800 bg-slate-900/60 p-6">
          <h2 className="text-lg font-semibold text-white">1. Data Collected</h2>
          <p className="text-sm leading-relaxed text-slate-300">
            CampusFix collects only the operational and identity fields required for campus
            infrastructure maintenance: full name, email address, institution, enrollment or
            employee ID, academic department, academic year (optional), optional contact number,
            profile photograph (optional), maintenance report descriptions, location/asset
            identifiers, uploaded issue photographs, and repair verification records.
          </p>
        </section>

        <section className="space-y-2 rounded-xl border border-slate-800 bg-slate-900/60 p-6">
          <h2 className="text-lg font-semibold text-white">2. Credential &amp; Storage Security</h2>
          <p className="text-sm leading-relaxed text-slate-300">
            Authentication credentials are managed exclusively by Supabase Auth. CampusFix never
            stores plaintext passwords in application tables. Uploaded issue photographs, repair
            evidence, and profile avatars reside in private storage buckets accessed only via
            authorized, time-limited signed URLs.
          </p>
        </section>

        <section className="space-y-2 rounded-xl border border-slate-800 bg-slate-900/60 p-6">
          <h2 className="text-lg font-semibold text-white">3. Shared Issue Privacy</h2>
          <p className="text-sm leading-relaxed text-slate-300">
            To enable duplicate confirmation without compromising student safety, shared campus
            issue views redact reporter names, personal contact details, private attachments, and
            exact private hostel room numbers from unrelated students.
          </p>
        </section>

        <section className="space-y-2 rounded-xl border border-slate-800 bg-slate-900/60 p-6">
          <h2 className="text-lg font-semibold text-white">4. Campus Isolation &amp; Exports</h2>
          <p className="text-sm leading-relaxed text-slate-300">
            Database Row Level Security restricts access to records belonging to the user&apos;s
            authorized campus and role. Users can review and export their personal profile and
            submitted report data from account settings.
          </p>
        </section>
      </main>
    </div>
  );
}
