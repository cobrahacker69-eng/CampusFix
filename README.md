# CampusFix — Smart Campus Management & Maintenance Intelligence Platform

<p align="center">
  <strong>Report · Track · Resolve · Improve</strong><br />
  An auditable, multi-campus facility maintenance and operational intelligence platform built with Next.js 16, React 19, TypeScript, Tailwind CSS, Leaflet, Recharts, and Supabase (PostgreSQL + RLS + Private Storage + Realtime).<br /><br />
  <a href="https://github.com/cobrahacker69-eng/CampusFix/actions/workflows/ci.yml"><img src="https://github.com/cobrahacker69-eng/CampusFix/actions/workflows/ci.yml/badge.svg" alt="CampusFix CI" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-emerald.svg" alt="MIT License" /></a>
</p>

> **Independent Prototype Notice:** CampusFix includes a live multi-campus workspace seeded with **Northbridge Polytechnic** (isolated fictional demo campus) and an independent **Ramaiah Institute of Technology (MSRIT), Bengaluru** prototype workspace built strictly from verified public institutional publications and OpenStreetMap data. CampusFix is **not** officially operated, endorsed, or connected to MSRIT authorities.

---

## 1. Project Vision & Problem Statement

University campuses often manage facility maintenance through scattered emails, WhatsApp messages, paper registers, or generic ticketing forms that lack spatial context, duplicate detection, technician workload visibility, and repair verification.

**CampusFix** unifies students, faculty, technicians, and campus administrators on one role-scoped, row-level-secured platform that:
1. **Eliminates duplicate complaints** via location-aware duplicate detection and community confirmation boosting.
2. **Enforces repair accountability** through an 8-stage state machine where reporters verify completed repairs with photographic evidence before closure.
3. **Connects maintenance to real campus geography** using an interactive Leaflet/OpenStreetMap campus explorer, room metadata, and printable QR location/asset tags.
4. **Surfaces rule-based operational intelligence** (recurring failures, building hotspots, SLA risk, and preventive maintenance schedules) derived strictly from live database records without fabricated metrics.

---

## 2. Application Screenshots

| Public Welcome & Auth Portal | Administrator Dashboard (MSRIT Prototype) |
| :---: | :---: |
| ![Public Welcome Page](docs/screenshots/welcome.png) | ![Administrator Dashboard](docs/screenshots/dashboard-msrit.png) |

| Interactive MSRIT Campus Map (OSM) | Campus Infrastructure & QR Management |
| :---: | :---: |
| ![Interactive Campus Map](docs/screenshots/campus-map-msrit.png) | ![Campus Infrastructure](docs/screenshots/infrastructure-msrit.png) |

| Guided 3-Step Issue Reporting | Campus Maintenance Intelligence |
| :---: | :---: |
| ![Guided 3-Step Reporting](docs/screenshots/report-wizard.png) | ![Campus Intelligence](docs/screenshots/intelligence-msrit.png) |

| Analytics & Operational Reports | Work Orders Control Center |
| :---: | :---: |
| ![Analytics and Reports](docs/screenshots/analytics-msrit.png) | ![Work Orders](docs/screenshots/work-orders.png) |

| Profile & Account Settings | Mobile Responsive Dashboard |
| :---: | :---: |
| ![Settings and Profile](docs/screenshots/settings-msrit.png) | ![Mobile Dashboard](docs/screenshots/mobile-dashboard.png) |

---

## 3. Verified Platform Features

- **Multi-Campus Isolation & Role-Based Workspaces**: Strict campus-scoped data access for `STUDENT`, `FACULTY`, `TECHNICIAN`, and `ADMINISTRATOR` roles across independent campuses (`northbridge-polytechnic` and `msrit-bengaluru`).
- **Guided 3-Step Issue Reporting (`/issues/new`)**:
  - Step 1: Campus, building, verified floor, room/common area, optional asset, map/QR prefill, and conditional unlisted-room entry.
  - Step 2: Problem category, title, description, urgency explanation, and photo uploads with magic-byte validation and previews.
  - Step 3: Live duplicate suggestions, explainable priority recommendation, privacy-safe user+campus draft persistence, and `CF-YYYY-NNNN` ticket generation.
- **Interactive Campus Map & Explorer (`/map`)**:
  - Leaflet + OpenStreetMap (`OSM Standard`, `Auto`, `Clean Light`, `Dark Atlas`) with campus boundary polygon, fit/reset/fullscreen controls, searchable building & room directory, facility-type filters, and selectable layers (*Campus Directory*, *Maintenance Activity*, *Facilities*, *Equipment*, *Maintenance Hotspots*).
  - Seamless deep-linking from Building → Room → Asset → Prefilled Issue Report.
- **Campus Infrastructure & QR Tagging (`/admin/locations`)**:
  - Unified 5-tab management for **Buildings**, **Rooms & Facilities**, **Assets**, **Room Allocations** (with schedule conflict checks), and **QR Tags**.
  - CSV bulk import with template download, validation preview, duplicate detection, and idempotent commits.
  - Individual and bulk printable QR labels (PNG download + print-to-PDF) routing to `/report/qr/[token]` with auth-preserving redirects.
- **Triage, Dispatch & Work Orders (`/admin/issues`, `/work-orders`)**:
  - Technician assignment filtered strictly to active `TECHNICIAN` memberships in the active campus, displaying specialization, availability status, department, active workload, and overdue counts.
  - Full technician repair lifecycle: accept/decline → start work → upload repair evidence → mark completed → reporter verification or reopening.
- **Campus Maintenance Intelligence (`/intelligence`)**:
  - Transparent rule-based health score (with explicit *Insufficient Data* guard below threshold), recurring failure detection, building hotspots, department workload, and preventive maintenance inspection schedules.
- **Analytics & Printable Reports (`/analytics`)**:
  - Lazy-loaded Recharts visualizations with `Asia/Kolkata` timezone grouping, category/building/priority/date filters, formula-safe CSV export, and clean print-to-PDF operational reports.
- **Announcements, Notifications & Settings (`/admin/announcements`, `/notifications`, `/settings`)**:
  - Draft/Preview/Schedule/Publish/Archive announcement lifecycle with role & department targeting and deduplicated notification dispatch.
  - Instant local-first theme switching (`useCampusTheme` updating DOM in ~6.3ms with asynchronous DB sync), avatar upload/removal, campus-scoped institutional details, password reauthentication, and personal JSON data export.

---

## 4. MSRIT Campus Integration & Dataset Limitations

The **Ramaiah Institute of Technology (MSRIT)** prototype dataset (`data/msrit-campus-dataset.json`, imported via `scripts/import-msrit-campus.mjs` and validated via `scripts/validate-msrit-dataset.mjs`) is sourced exclusively from verified public MSRIT pages (`msrit.edu`), the Dec 2019 NAAC Self Study Report, published 2026 timetables, and OpenStreetMap (`docs/MSRIT_DATA_SOURCES.md`):

- **15 Buildings & Facilities**: **4** geographically mapped via OpenStreetMap (`Architecture Block`, `Multi Purpose Block`, `MSRIT Boys Hostel Engg`, `Quadrangle`) + campus boundary (`way/166365464`); **11** remain directory-only pending verified public coordinates.
- **18 Registered Rooms & Facilities**: **10** include published seating capacities; unknown capacities or floors are never fabricated or displayed as zero.
- **14 Academic & Service Departments** and **15 Maintenance Categories**.
- **4 Term-Specific Room Allocations**: Imported from published 2026 AI & DS / IEM timetables (explicitly labeled as published schedules, **not** real-time room occupancy).
- **0 Fabricated Equipment Assets**: MSRIT equipment inventory starts empty until authorized administrators register real assets.

---

## 5. Technology Stack

| Layer | Technology |
| :--- | :--- |
| **Framework & UI** | Next.js `16.5.3` (App Router, Turbopack, Cache Components), React `19.3.1`, TypeScript `^5`, Tailwind CSS `^4.3.3` |
| **Backend & Database** | Supabase PostgreSQL, Row-Level Security (RLS), PL/pgSQL Workflow RPCs, Supabase Auth, Private Storage, Realtime |
| **Maps & Visualization** | Leaflet `^1.9.4` + OpenStreetMap, Recharts `^3.11.3` (lazy-loaded), `qrcode` `^1.5.4` |
| **Testing & Quality** | Vitest `^5.1.2` (unit & security invariants), Playwright `^1.66.0` (Desktop Chrome & Pixel 7 E2E), ESLint, `tsc --noEmit` |
| **Hosting & CI/CD** | Vercel (Hobby-compatible daily cron) + GitHub Actions CI & optional free 30-minute scheduler |

---

## 6. System & Database Architecture

```text
Browser (Next.js App Router + React 19 + useCampusTheme)
   │
   ├── src/proxy.ts (Optimistic session & route protection)
   ├── Server Components (React cache() session/campus context + connection())
   ├── API Route Handlers (/api/issues, /api/work-orders, /api/admin/*, /api/qr, /api/cron/*)
   │
   ▼
Supabase PostgreSQL (Migrations 0001–0009)
   ├── Row-Level Security (campus_id + role isolation via app.is_campus_admin / is_campus_staff)
   ├── Triggers (handle_new_auth_user -> STUDENT only, prevent_membership_self_escalation, status transition guard)
   ├── Workflow RPCs (create_issue_with_audit, assign_work_order, update_work_order_status, verify_or_reopen_issue)
   └── Private Storage Buckets (issue-attachments, work-order-evidence, avatars) via short-lived signed URLs
```

### Migrations (`supabase/migrations/`)
1. `0001_extensions_and_types.sql` — Extensions, enums (`user_role`, `issue_status`, `issue_priority`, `work_order_status`, etc.)
2. `0002_core_tables.sql` — Campuses, profiles, memberships, buildings, locations, assets, issues, work orders, comments, notifications, audit logs
3. `0003_security_functions_and_triggers.sql` — Helper security functions, signup trigger, escalation guard, `CF-YYYY-NNNN` reference generator, status transition trigger
4. `0004_rls_policies.sql` — Strict campus- and role-scoped RLS policies
5. `0005_storage_buckets_and_policies.sql` — Private buckets and path-scoped storage policies
6. `0006_workflow_rpcs.sql` — Transactional RPCs for issue creation, duplicate confirmation, assignment, work-order transitions, and audit logging
7. `0007_msrit_campus_metadata_and_allocations.sql` — Departments, building provenance, coordinates/polygons, room allocations
8. `0008_phase10_operational_features.sql` — Technician specialization/availability, campus-scoped institutional metadata, preventive maintenance schedules, announcement lifecycle
9. `0009_fix_membership_delete_trigger.sql` — Hardens `prevent_membership_self_escalation()` to return `OLD` on `BEFORE DELETE`, distinguish privileged backend/cascade roles from anonymous requests, serialize per-campus last-administrator checks, and block cross-campus `campus_id`/`user_id` reassignment

---

## 7. Maintenance Lifecycle

```text
SUBMITTED ──► UNDER_REVIEW ──► ASSIGNED ──► IN_PROGRESS ──► RESOLVED_AWAITING_VERIFICATION ──► CLOSED
    │              │               │                                      │
    └──────────────┴──► DUPLICATE / REJECTED                              └──► REOPENED ──► ASSIGNED
```

- **Priority & SLA**: Server-computed recommended priority based on category, urgency, and community confirmations (`CRITICAL` 4h, `HIGH` 24h, `MEDIUM` 72h, `LOW` 120h).
- **Audit Integrity**: Every status transition, priority override, assignment, and administrative closure appends an immutable `audit_logs` record.

---

## 8. Security Architecture

- **Defense-in-Depth**: `src/proxy.ts` optimistic checks + Server Component/API session verification + PostgreSQL RLS + `SECURITY DEFINER` workflow RPCs.
- **Role & Campus Isolation**: Public signups default strictly to `STUDENT`; `active_campus_id` switching validates active membership; `last-administrator` protection prevents self-lockout; cross-campus ID injection is rejected server-side.
- **Upload & Export Safety**: Magic-byte verification (JPEG/PNG/WEBP), size caps (5 MB issue/repair photos, 2 MB avatars), sanitized filenames, private signed URLs, CSV formula-injection neutralization (`escapeCsvCell`), relative redirect validation (`sanitizeNextPath`), and `timingSafeEqual` cron secret verification.

---

## 9. Local Setup & Testing

### Prerequisites
- Node.js 20+ and npm
- A Supabase project with migrations `0001`–`0009` applied

### Installation
```bash
git clone <your-repo-url>
cd CampusFix
npm ci
cp .env.example .env.local
# Fill NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY, CRON_SECRET
```

Optional MSRIT campus dataset import & verification:
```bash
node scripts/import-msrit-campus.mjs
node scripts/validate-msrit-dataset.mjs
```

### Verification Commands & Measured Results

| Check | Command | Verified Result |
| :--- | :--- | :--- |
| **Lint** | `npm run lint` | Passed (0 errors) |
| **TypeScript** | `npm run typecheck` | Passed (`tsc --noEmit`, 0 errors) |
| **Unit & Security Tests** | `npm run test:run` | **12 files, 46 tests passed** (Vitest) |
| **Production Build** | `npm run build` | Compiled **47 route entries** (`Next.js 16.5.3` Turbopack) |
| **Browser E2E Tests** | `npm run test:e2e` | **8 tests passed** (`chromium` + `mobile-chrome`, Playwright) |

### Measured Runtime Performance (Phase 11 Production Benchmarks)
- **Theme DOM switch (`useCampusTheme`)**: `6.3ms` (immediate local DOM update; asynchronous DB persistence)
- **Admin login → Dashboard**: `1142ms`
- **Student login → Dashboard**: `1189ms`
- **Warm route navigation (`/analytics`)**: `63ms`

---

## 10. Deployment Guide (Vercel Hobby + Supabase)

1. **Supabase Setup**:
   - Ensure migrations `0001`–`0013` are applied on your Supabase project (`0012` enforces the Single-Administrator owner model, `TECHNICIAN`/`FACULTY` access-request restriction, and centralized issue verification/archival; `0013` enforces RLS isolation on `work_orders`, `repair_evidence`, and `issue_status_history` with `get_sanitized_issue_history()`).
   - Multi-user concurrent sessions on the same machine should use separate browser profiles or incognito/private windows because `@supabase/ssr` authentication cookies are shared across tabs in a single browser profile.
   - In **Authentication → URL Configuration**, set **Site URL** to `https://<your-vercel-domain>` and add Redirect URLs:
     - `https://<your-vercel-domain>/auth/callback`
     - `https://<your-vercel-domain>/auth/reset-password`
2. **Vercel Environment Variables**:
   - `NEXT_PUBLIC_APP_URL` = `https://<your-vercel-domain>` (required for production QR code URLs)
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` (or `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`)
   - `SUPABASE_SERVICE_ROLE_KEY` (or `SUPABASE_SECRET_KEY`, server-only)
   - `CRON_SECRET` (`openssl rand -hex 32`)
   - `NEXT_PUBLIC_DEFAULT_CAMPUS_SLUG` = `northbridge-polytechnic` (or `msrit-bengaluru`)
   - `NEXT_PUBLIC_ENABLE_GOOGLE_OAUTH` = `false`
3. **Free-Tier Scheduling**:
   - `vercel.json` configures a Hobby-compatible daily cron (`0 2 * * *`) on `/api/cron/process-schedules`.
   - For higher-frequency free scheduling (every 30 minutes), add `APP_URL` (repository variable) and `CRON_SECRET` (repository secret) in GitHub Repository Settings to enable `.github/workflows/schedule-cron.yml`.
   - Authenticated campus administrators can also trigger schedule processing on demand from the UI.
4. **Bootstrap First Admin**:
   - Run `node scripts/bootstrap-admin.mjs` securely against your production credentials, then sign in and rotate the temporary password.

---

## 11. License

This project is licensed under the **MIT License** — see [LICENSE](LICENSE) for details. Copyright (c) 2026 Khushal Soni.
