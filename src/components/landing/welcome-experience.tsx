"use client";

import * as React from "react";
import Link from "next/link";
import { motion } from "motion/react";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BarChart3,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  Clock,
  FileCheck2,
  GraduationCap,
  Layers,
  Lock,
  QrCode,
  Shield,
  ShieldCheck,
  Sparkles,
  Users,
  Wrench,
} from "lucide-react";
import { CampusFixLogo } from "@/components/brand/campusfix-logo";
import { AuthPanel, ROLE_PORTALS } from "@/components/auth/auth-panel";
import { Badge } from "@/components/ui/badge";
import type { UserRole } from "@/types/domain";

const PROBLEMS = [
  {
    title: "Fragmented Reporting Channels",
    description:
      "Complaints scattered across emails, spreadsheets, and chat groups get lost without reference codes or ownership.",
  },
  {
    title: "Duplicate Ticket Overload",
    description:
      "Twenty students reporting the same broken projector or hostel water outage clogs technician queues instead of showing impact.",
  },
  {
    title: "Unverified Ticket Closures",
    description:
      "Issues get marked resolved without repair evidence or confirmation from the people actually using the space.",
  },
  {
    title: "Zero Asset Failure Memory",
    description:
      "Repeated electrical trips or HVAC breakdowns are treated as isolated tickets rather than recurring infrastructure risks.",
  },
];

const WORKFLOW_STEPS = [
  { step: "01", title: "Reporting", detail: "QR scan or structured location & asset form" },
  { step: "02", title: "Categorization", detail: "Facility, IT, hostel, lab & safety tagging" },
  { step: "03", title: "Prioritization", detail: "Explainable rule-based urgency & SLA target" },
  { step: "04", title: "Assignment", detail: "Admin dispatch to qualified maintenance staff" },
  { step: "05", title: "Repair", detail: "Work order acceptance, notes & progress logs" },
  { step: "06", title: "Verification", detail: "Repair evidence + Administrator verification" },
  { step: "07", title: "Closure", detail: "Verified vs documented admin closure audit" },
  { step: "08", title: "Intelligence", detail: "Health scoring, hotspots & recurrence rules" },
];

const FEATURES = [
  {
    icon: Layers,
    title: "Smart Duplicate Detection",
    description:
      "Matches campus, building, location, asset, and normalized text similarity before submission so users can confirm an active issue once.",
  },
  {
    icon: AlertTriangle,
    title: "Explainable Priority & Safety",
    description:
      "Rule-based urgency scoring explains every priority recommendation while surfacing emergency contacts for hazardous conditions.",
  },
  {
    icon: QrCode,
    title: "QR Asset & Room Reporting",
    description:
      "Scan printed room or equipment QR labels to prefill location metadata and inspect authorized repair history—zero secrets embedded.",
  },
  {
    icon: ClipboardCheck,
    title: "Verified Repair Lifecycle",
    description:
      "Strict state machine prevents unauthorized skips, captures repair evidence in private buckets, and routes repairs for Administrator verification or return.",
  },
  {
    icon: Activity,
    title: "Campus Health Scoring",
    description:
      "Transparent 0–100 score combining normalized open severity, SLA compliance, verified resolution rate, and recurrence stability.",
  },
  {
    icon: BarChart3,
    title: "Audit-Ready Analytics",
    description:
      "Live database-derived category trends, building hotspots, department workload, and formula-safe CSV exports.",
  },
];

function PortalRoleIcon({ role, className }: { role: UserRole; className?: string }) {
  if (role === "ADMINISTRATOR") return <ShieldCheck className={className} />;
  if (role === "TECHNICIAN") return <Wrench className={className} />;
  if (role === "FACULTY") return <BookOpen className={className} />;
  return <GraduationCap className={className} />;
}

const FAQS = [
  {
    q: "Who can register publicly on CampusFix?",
    a: "Anyone with a valid email can create a Student account, or register and submit an access request for Faculty or Technician review. Faculty and Technician accounts remain pending until approved by the campus administrator. Administrator access is restricted strictly to the sole platform owner.",
  },
  {
    q: "Is CampusFix an emergency dispatch service?",
    a: "No. CampusFix is a maintenance workflow and infrastructure intelligence platform. When safety-critical conditions (such as electrical hazards or structural risks) are detected, CampusFix displays immediate campus emergency contacts and safety guidance, and clearly notes it is not continuously monitored emergency dispatch.",
  },
  {
    q: "How is student privacy protected on shared issue lists?",
    a: "Hostel and sensitive residential locations are privacy-restricted. Shared campus views omit reporter identities, contact details, private attachments, and exact private room identifiers for unrelated users.",
  },
  {
    q: "How does the Campus Health Score work?",
    a: "The 0–100 score uses documented, configurable weights across normalized unresolved severity load, SLA compliance, verified resolution rate, and asset recurrence stability. Insufficient data is explicitly reported rather than fabricating healthy scores.",
  },
];

export function WelcomeExperience() {
  const [openFaq, setOpenFaq] = React.useState<number | null>(0);
  const [selectedRole, setSelectedRole] = React.useState<UserRole>("STUDENT");

  const selectRoleAndFocus = (role: UserRole) => {
    setSelectedRole(role);
    const el = document.getElementById("auth-portal-card");
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  };

  return (
    <div className="min-h-screen bg-[#070d19] text-slate-100">
      {/* Subtle architectural background grid */}
      <div
        className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_top_right,_rgba(16,185,129,0.12),_transparent_50%),radial-gradient(ellipse_at_bottom_left,_rgba(20,184,166,0.08),_transparent_45%)]"
        aria-hidden="true"
      />

      {/* Top Navigation */}
      <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-[#070d19]/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link href="/" className="text-white">
            <CampusFixLogo showTagline />
          </Link>
          <nav className="hidden items-center gap-6 text-sm text-slate-300 md:flex">
            <a href="#workflow" className="hover:text-emerald-400 transition-colors">
              Workflow
            </a>
            <a href="#features" className="hover:text-emerald-400 transition-colors">
              Capabilities
            </a>
            <a href="#roles" className="hover:text-emerald-400 transition-colors">
              Roles
            </a>
            <a href="#security" className="hover:text-emerald-400 transition-colors">
              Security
            </a>
            <a href="#faq" className="hover:text-emerald-400 transition-colors">
              FAQ
            </a>
          </nav>
          <div className="flex items-center gap-3">
            <Link
              href="/login"
              className="rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-200 hover:border-emerald-500/50 hover:text-white transition-colors"
            >
              Portal Sign In
            </Link>
          </div>
        </div>
      </header>

      <main className="relative z-10">
        {/* Hero Section: Above-the-fold Value Prop + Immediate Auth Panel */}
        <section className="mx-auto max-w-7xl px-4 pt-10 pb-16 sm:px-6 lg:px-8 lg:pt-14">
          <div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-12 lg:gap-12">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4 }}
              className="space-y-6 lg:col-span-7 lg:pt-4"
            >
              <Badge className="border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs text-emerald-300">
                <Sparkles className="h-3.5 w-3.5" />
                Smart Campus Management &amp; Maintenance Intelligence
              </Badge>

              <h1 className="text-3xl font-bold tracking-tight text-white sm:text-5xl sm:leading-[1.12]">
                Infrastructure accountability from{" "}
                <span className="bg-gradient-to-r from-emerald-400 to-teal-300 bg-clip-text text-transparent">
                  first report
                </span>{" "}
                to{" "}
                <span className="bg-gradient-to-r from-teal-300 to-sky-400 bg-clip-text text-transparent">
                  verified repair
                </span>
                .
              </h1>

              <p className="max-w-2xl text-base leading-relaxed text-slate-300 sm:text-lg">
                CampusFix unifies students, faculty, maintenance technicians, and campus
                administrators on one auditable platform—eliminating duplicate complaints,
                enforcing repair verification, and surfacing recurring building &amp; asset risks.
              </p>

              {/* Real operational pillars (no invented statistics) */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 pt-2">
                <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-emerald-400">
                    <CheckCircle2 className="h-4 w-4" />
                    Verified Closure
                  </div>
                  <p className="mt-1 text-xs text-slate-400">
                    Reporters inspect evidence and verify fixes or reopen unresolved issues.
                  </p>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-teal-400">
                    <Clock className="h-4 w-4" />
                    SLA &amp; Escalation
                  </div>
                  <p className="mt-1 text-xs text-slate-400">
                    Explainable rule-based priority with real-time overdue monitoring.
                  </p>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-sky-400">
                    <Lock className="h-4 w-4" />
                    Private &amp; Campus-Scoped
                  </div>
                  <p className="mt-1 text-xs text-slate-400">
                    Each campus and user role sees only authorized reports, rooms, and evidence.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-slate-400">
                <a
                  href="#workflow"
                  className="inline-flex items-center gap-1.5 font-medium text-emerald-400 hover:text-emerald-300"
                >
                  Inspect 8-stage issue lifecycle <ArrowRight className="h-3.5 w-3.5" />
                </a>
                <span>·</span>
                <a href="#security" className="hover:text-slate-200">
                  Review security &amp; privacy architecture
                </a>
              </div>
            </motion.div>

            {/* Immediate above-the-fold Auth Panel */}
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.05 }}
              className="lg:col-span-5"
            >
              <AuthPanel selectedRole={selectedRole} onRoleChange={setSelectedRole} />
            </motion.div>
          </div>
        </section>

        {/* Real-World Problems */}
        <section className="border-t border-slate-800/80 bg-slate-950/40 py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
                Why campuses replace ad-hoc ticketing
              </p>
              <h2 className="mt-2 text-2xl font-bold tracking-tight text-white sm:text-3xl">
                Solving everyday campus maintenance breakdowns
              </h2>
            </div>

            <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {PROBLEMS.map((item) => (
                <div
                  key={item.title}
                  className="rounded-xl border border-slate-800 bg-slate-900/60 p-5"
                >
                  <h3 className="text-sm font-semibold text-white">{item.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-400">
                    {item.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* End-to-End Lifecycle Workflow */}
        <section id="workflow" className="border-t border-slate-800/80 py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
                How CampusFix Works
              </p>
              <h2 className="mt-2 text-2xl font-bold tracking-tight text-white sm:text-3xl">
                From First Report to Verified Resolution
              </h2>
              <p className="mt-2 text-sm text-slate-400">
                Every maintenance issue follows eight transparent stages—from interactive campus
                map or QR reporting through technician repair and reporter sign-off.
              </p>
            </div>

            <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {WORKFLOW_STEPS.map((s) => (
                <div
                  key={s.step}
                  className="relative rounded-xl border border-slate-800 bg-slate-900/50 p-4"
                >
                  <span className="font-mono text-xs font-semibold text-emerald-400">
                    STAGE {s.step}
                  </span>
                  <h3 className="mt-1 text-base font-semibold text-white">{s.title}</h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-400">{s.detail}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Core Capabilities */}
        <section id="features" className="border-t border-slate-800/80 bg-slate-950/40 py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
                Core Capabilities
              </p>
              <h2 className="mt-2 text-2xl font-bold tracking-tight text-white sm:text-3xl">
                Purpose-built for campus infrastructure &amp; IT facilities
              </h2>
            </div>

            <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map((feat) => {
                const Icon = feat.icon;
                return (
                  <div
                    key={feat.title}
                    className="rounded-xl border border-slate-800 bg-slate-900/60 p-6 transition-colors hover:border-emerald-500/40"
                  >
                    <div className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-400">
                      <Icon className="h-5 w-5" />
                    </div>
                    <h3 className="mt-4 text-base font-semibold text-white">{feat.title}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-slate-400">
                      {feat.description}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Role Benefits */}
        <section id="roles" className="border-t border-slate-800/80 py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-3xl">
              <p className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
                Role-Specific Workspaces &amp; Account Setup
              </p>
              <h2 className="mt-2 text-2xl font-bold tracking-tight text-white sm:text-3xl">
                Built around every campus stakeholder
              </h2>
              <p className="mt-2 text-sm text-slate-400">
                Students register directly with email verification for immediate access.
                Administrators, Technicians, and Faculty sign in with a verified account and submit
                an access request for campus administrator approval.
              </p>
            </div>

            <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {ROLE_PORTALS.map((portal) => {
                const isSelected = portal.role === selectedRole;
                return (
                  <div
                    key={portal.role}
                    className={`flex flex-col justify-between rounded-xl border p-5 transition-colors ${
                      isSelected
                        ? "border-emerald-500/60 bg-slate-900/90 shadow-lg shadow-emerald-950/30"
                        : "border-slate-800 bg-slate-900/60 hover:border-slate-700"
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <PortalRoleIcon
                            role={portal.role}
                            className={`h-5 w-5 ${portal.accentClass}`}
                          />
                          <h3 className="text-base font-semibold text-white">{portal.title}</h3>
                        </div>
                        {portal.publicSignup ? (
                          <Badge variant="default">Public Signup</Badge>
                        ) : (
                          <Badge variant="outline">Admin Provisioned</Badge>
                        )}
                      </div>
                      <p className="mt-2 text-xs leading-relaxed text-slate-400">
                        {portal.shortDesc}
                      </p>
                      <ul className="mt-4 space-y-2 text-xs text-slate-300">
                        {portal.features.map((point) => (
                          <li key={point} className="flex items-start gap-2">
                            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                            <span>{point}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <button
                      type="button"
                      onClick={() => selectRoleAndFocus(portal.role)}
                      className={`mt-5 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors cursor-pointer ${
                        isSelected
                          ? "border-emerald-500 bg-emerald-600 text-white hover:bg-emerald-500"
                          : "border-slate-700 bg-slate-950/70 text-slate-200 hover:border-emerald-500/50 hover:text-white"
                      }`}
                    >
                      <span>Sign in as {portal.title}</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Security & Privacy */}
        <section id="security" className="border-t border-slate-800/80 bg-slate-950/40 py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-center">
              <div className="lg:col-span-7">
                <p className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
                  Security &amp; Data Governance
                </p>
                <h2 className="mt-2 text-2xl font-bold tracking-tight text-white sm:text-3xl">
                  Defense-in-depth from browser to PostgreSQL
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-slate-300">
                  CampusFix separates authentication, authorization, and private storage cleanly.
                  Hiding UI controls is never relied on for security—every query and mutation is
                  validated server-side and enforced at the database layer.
                </p>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:col-span-5">
                {[
                  {
                    icon: Shield,
                    title: "PostgreSQL RLS",
                    text: "Row-level isolation per campus, role, and ownership.",
                  },
                  {
                    icon: Lock,
                    title: "Private Storage Buckets",
                    text: "Short-lived signed URLs + MIME/magic-byte file verification.",
                  },
                  {
                    icon: FileCheck2,
                    title: "Immutable Audit Logs",
                    text: "Role changes, priority overrides, and transitions tracked.",
                  },
                  {
                    icon: Users,
                    title: "Safe Public Views",
                    text: "Private hostel rooms & reporter PII redacted from peers.",
                  },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <div
                      key={item.title}
                      className="rounded-xl border border-slate-800 bg-slate-900/70 p-4"
                    >
                      <Icon className="h-4 w-4 text-emerald-400" />
                      <h3 className="mt-2 text-sm font-semibold text-white">{item.title}</h3>
                      <p className="mt-1 text-xs text-slate-400">{item.text}</p>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="border-t border-slate-800/80 py-16">
          <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
            <h2 className="text-center text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Frequently Asked Questions
            </h2>
            <div className="mt-8 space-y-3">
              {FAQS.map((item, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div
                    key={item.q}
                    className="rounded-xl border border-slate-800 bg-slate-900/60"
                  >
                    <button
                      type="button"
                      onClick={() => setOpenFaq(isOpen ? null : idx)}
                      aria-expanded={isOpen}
                      className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm font-medium text-white cursor-pointer"
                    >
                      <span>{item.q}</span>
                      <ChevronDown
                        className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${
                          isOpen ? "rotate-180" : ""
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <div className="border-t border-slate-800/80 px-5 py-3.5 text-sm leading-relaxed text-slate-300">
                        {item.a}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="relative z-10 border-t border-slate-800 bg-[#050a14] py-10">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-6 px-4 sm:flex-row sm:items-center sm:px-6 lg:px-8">
          <div>
            <CampusFixLogo size="sm" />
            <p className="mt-2 max-w-md text-xs text-slate-400">
              Campus infrastructure, facilities, and IT maintenance intelligence platform. Not an
              emergency response or medical dispatch system.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-6 text-xs text-slate-400">
            <Link href="/privacy" className="hover:text-emerald-400">
              Privacy Policy
            </Link>
            <Link href="/terms" className="hover:text-emerald-400">
              Terms of Use
            </Link>
            <Link href="/login" className="hover:text-emerald-400">
              Sign In
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
