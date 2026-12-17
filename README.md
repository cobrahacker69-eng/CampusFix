# CampusFix — Smart Campus Management & Maintenance Intelligence Platform

**Tagline:** Report. Track. Resolve. Improve.

CampusFix is a full-stack campus infrastructure, facilities, residential maintenance, and IT equipment management platform built with Next.js App Router, TypeScript (strict), Tailwind CSS, Supabase (Auth, PostgreSQL with Row Level Security, Private Storage, Realtime), Recharts, Vitest, and Playwright.

---

## 1. Problem Statement & Solution

Colleges and universities frequently struggle with fragmented maintenance reporting (emails, spreadsheets, chat messages), duplicate complaints flooding technicians, tickets closed without repair verification, and zero institutional memory of recurring equipment failures.

CampusFix unifies students, faculty, maintenance technicians, and campus administrators around one auditable lifecycle:

`Reporting → Categorization → Prioritization → Assignment → Repair → Verification → Closure → Historical Analysis → Preventive Recommendations`

---

## 2. Core Features

- **Premium Public Welcome & Immediate Auth Portal (`/`)**: Above-the-fold Sign In / Create Account / Password Recovery panel, lifecycle overview, role benefits, security posture, FAQ, Privacy Policy (`/privacy`), and Terms of Use (`/terms`).
- **Role-Based Access & Campus Isolation**:
  - `STUDENT`: Report issues, browse privacy-safe shared issues, confirm active issues (1/user/issue), comment, verify repairs, reopen unresolved complaints, manage personal profile & settings.
  - `FACULTY`: All reporting capabilities plus classroom/lab reporting and intelligence/analytics visibility.
  - `TECHNICIAN`: Manage assigned work orders (`/work-orders`), accept/decline tasks, update progress, upload repair evidence to private storage, and submit for reporter verification.
  - `ADMINISTRATOR`: Campus-wide triage (`/admin/issues`), technician dispatch, priority overrides with mandatory audit reasons, building/location/asset & QR management (`/admin/locations`), staff role provisioning (`/admin/staff`), announcements (`/admin/announcements`), and audit logs.
- **Validated Issue State Machine**: Server- and DB-trigger-enforced transitions (`SUBMITTED` → `UNDER_REVIEW` → `ASSIGNED` → `IN_PROGRESS` → `RESOLVED_AWAITING_VERIFICATION` → `CLOSED`, plus `REOPENED`, `REJECTED`, `DUPLICATE`), distinguishing reporter-verified closures (`VERIFIED_BY_REPORTER`) from documented administrative closures (`ADMIN_CLOSED`).
- **Smart Duplicate Detection**: Campus-scoped active issue matching across asset, location, building, category, and PostgreSQL `pg_trgm` text similarity (`find_duplicate_issues`), with atomic 1-confirmation-per-user (`confirm_existing_issue`).
- **Explainable Priority & Safety Engine**: Deterministic rule-based scoring (`LOW`–`CRITICAL`) with human-readable reasons, safety hazard banners, campus emergency contacts, and explicit notice that CampusFix is not a continuously monitored emergency dispatch service.
- **QR-Based Location & Asset Reporting**: Generate printable PNG/SVG QR tags (`/api/qr`) containing only opaque location/asset UUID tokens (`/report/qr/[token]`) with auth redirect preservation and asset maintenance history (`/assets/[id]`).
- **Campus Intelligence Engine (`/intelligence`)**:
  - **Campus Health Score (0–100)**: Weighted across normalized open severity load (35%), SLA compliance (25%), verified resolution rate (25%), and recurrence stability (15%), explicitly reporting `INSUFFICIENT_DATA` when sample size is sparse.
  - **Recurring Failure Detection & Rule-Based Recommendations**: Deterministic heuristics flagging repeated asset/zone failures and overdue backlog ratios.
  - **Schematic Building Hotspots & Department Workload**.
- **Analytics & Reports (`/analytics`)**: Interactive Recharts dashboards, documented metric denominators, print report view, and spreadsheet-formula-injection-safe CSV export (`/api/analytics/export`).
- **Profile, Theme & Data Export (`/settings`)**: Persistent profile editing, private avatar uploads (`profile-avatars`), light/dark/system theme switcher, notification toggles, password updates, and JSON personal data export (`/api/profile/export`).

---

## 3. System & Database Architecture

### Normalized PostgreSQL Schema (`supabase/migrations/`)

1. `0001_extensions_and_types.sql`: `pgcrypto`, `pg_trgm`, `issue_reference_seq`, `set_updated_at()`.
2. `0002_core_tables.sql`: 21 normalized tables (`campuses`, `departments`, `profiles`, `campus_memberships`, `buildings`, `locations`, `issue_categories`, `assets`, `issues`, `issue_attachments`, `issue_confirmations`, `issue_comments`, `work_orders`, `issue_status_history`, `repair_evidence`, `resolution_feedback`, `notifications`, `user_preferences`, `announcements`, `maintenance_rules`, `audit_logs`).
3. `0003_security_functions_and_triggers.sql`: RLS helper functions (`app.*`), least-privilege `STUDENT`-only signup trigger, self-escalation blocker trigger, `CF-YYYY-NNNN` reference generator, DB-level state machine validator, and atomic confirmation RPC.
4. `0004_rls_policies.sql`: Row Level Security enabled on all 21 tables with explicit `SELECT`, `INSERT`, `UPDATE`, and `DELETE` policies.
5. `0005_storage_buckets_and_policies.sql`: Private buckets (`issue-attachments`, `repair-evidence`, `profile-avatars`) with strict storage object RLS.
6. `0006_workflow_rpcs.sql`: Transactional RPCs (`find_duplicate_issues`, `transition_issue_status`, `assign_work_order`).

---

## 4. Technology Stack

- **Framework**: Next.js 16.5.3 (App Router, `proxy.ts`, Cache Components / PPR)
- **Language**: TypeScript (strict mode)
- **Styling & UI**: Tailwind CSS v4, custom shadcn-style primitives, Lucide icons, Motion, `next-themes`, Sonner
- **Database, Auth & Storage**: Supabase (`@supabase/ssr`, `@supabase/supabase-js`)
- **Validation & Forms**: Zod v4, React Hook Form
- **Charts & QR**: Recharts, `qrcode`
- **Testing & Quality**: Vitest, Testing Library, Playwright, ESLint, Prettier

---

## 5. Local Setup Instructions

### Prerequisites
- Node.js `>= 24.15` (tested on `v24.18.0`) and `npm`
- A Supabase project (hosted Supabase Cloud or local Supabase CLI with Docker)

### 1. Clone and install dependencies
```bash
npm install
```

### 2. Configure environment variables
Copy `.env.example` to `.env.local` and fill in your Supabase credentials:
```bash
cp .env.example .env.local
```

| Variable | Visibility | Purpose |
| :--- | :--- | :--- |
| `NEXT_PUBLIC_APP_URL` | Public | Base app URL for auth callbacks and QR links |
| `NEXT_PUBLIC_SUPABASE_URL` | Public | Supabase project API URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public | Supabase anonymous public key |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only | Used ONLY by `scripts/bootstrap-admin.mjs` (never expose to browser) |
| `NEXT_PUBLIC_DEFAULT_CAMPUS_SLUG` | Public | Default campus slug (`northbridge-polytechnic`) |
| `NEXT_PUBLIC_ENABLE_GOOGLE_OAUTH` | Public | Set `true` only if Google OAuth is configured in Supabase |

### 3. Apply database migrations & development seed
Execute the SQL files in `supabase/migrations/` in numeric order (`0001` through `0006`) via the Supabase SQL Editor or Supabase CLI:
```bash
npx supabase db push
```
For local/demo development data (clearly labeled fictional campus `"Northbridge Polytechnic University (Demo Campus)"`), run `supabase/seed.sql`. Never seed predictable privileged credentials into production.

### 4. Bootstrap the first Administrator
```bash
node scripts/bootstrap-admin.mjs --email admin@yourcampus.edu --name "Facilities Director" --campus northbridge-polytechnic --role ADMINISTRATOR
```
See [`docs/ADMIN_BOOTSTRAP.md`](docs/ADMIN_BOOTSTRAP.md) for full provisioning details.

### 5. Run locally
```bash
npm run dev
```

---

## 6. Testing & Verification Commands

```bash
npm run lint        # ESLint checks
npm run typecheck   # TypeScript strict check
npm run test:run    # Vitest unit & security invariant tests
npm run build       # Production Next.js build
npm run test:e2e    # Playwright end-to-end suite
```

---

## 7. Security Architecture

- **Defense-in-Depth Authorization**: Next.js `src/proxy.ts` enforces optimistic route protection, Server Components & API Route Handlers verify session + role + campus membership, and PostgreSQL RLS enforces row-level access even against direct queries.
- **Role-Escalation Prevention**: Public signup hardcodes `'STUDENT'` in `handle_new_auth_user()`. `trg_prevent_membership_escalation` prevents non-admin updates/deletes on `campus_memberships`.
- **Upload Security**: Magic-byte signature verification (JPEG/PNG/WEBP), strict file size limits (5 MB attachments / 2 MB avatars), sanitized filenames, private buckets, and short-lived signed URLs.
- **Injection & Redirect Safety**: Parameterized Supabase queries, `escapeCsvCell` formula neutralization (`=`, `+`, `-`, `@`, `\t`, `\r`), `sanitizeNextPath` relative redirect validation, sliding-window rate limiting, and HTTP security headers in `next.config.ts`.
- **Privacy-Safe Shared Views**: Private residential/hostel rooms omit exact room identifiers, reporter identity, and private attachments from unrelated users.

---

## 8. Deployment Instructions (Vercel + Supabase)

1. Push the repository to GitHub (verify `.env.local` is gitignored and never committed).
2. Create a production Supabase project, run `supabase/migrations/0001`–`0006`, insert your production campus/buildings/categories, and enable Email Confirmation in Supabase Auth settings.
3. Import the repository into Vercel and configure the environment variables from `.env.example` (set `NEXT_PUBLIC_APP_URL` to your production domain; keep `SUPABASE_SERVICE_ROLE_KEY` out of client env vars).
4. Add your production callback URL (`https://your-domain.vercel.app/auth/callback`) to Supabase Auth → URL Configuration → Redirect URLs.
5. Provision your first campus administrator using `scripts/bootstrap-admin.mjs` against the production Supabase credentials from a secure admin terminal, then sign in and rotate the temporary password.

---

## 9. Known Limitations & Unverified Live-Service Checks

- **Live Supabase End-to-End Execution**: In this development environment, Docker and live Supabase project credentials (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`) were not present. Accordingly, unit tests, static security invariant tests against SQL migrations, lint, TypeScript checks, production build, and Playwright browser checks on unauthenticated/redirect flows were executed locally, while live Supabase Auth sign-up/email verification, live PostgreSQL RLS execution against a running Postgres instance, and live Supabase Storage signed-URL uploads remain to be verified once Supabase credentials are connected.
- **Email & Push Notifications**: In-app database notifications + Supabase Realtime are implemented; external SMTP email templates or Web Push require configuring Supabase Auth SMTP / custom notification webhooks.

---

## 10. Future Improvements

- Automated scheduled overdue escalation job (Vercel Cron / Supabase `pg_cron`) invoking overdue alert creation for approaching SLA breaches.
- Multi-campus switcher UI for administrators overseeing multiple university campuses.
- Preventive maintenance calendar schedules linked to asset warranty and inspection intervals.
- Offline-capable PWA submission queue for basement/low-signal utility rooms.
