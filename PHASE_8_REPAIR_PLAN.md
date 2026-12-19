# Phase 8 Repair & Optimization Plan

**Branch:** `phase-8-repair` (branched from `main` at `2bc6a09`)  
**Linked Supabase Project:** `CampusFix` (`nbluaeeyhpdcskyiuwps`, `eu-west-1`)  
**Target:** Transform CampusFix from a passing build into a fast, error-free, production-grade application.

---

## Execution Stages

### Phase 8.1 — Reproduce & Eliminate Rendering, Hydration, and Runtime Errors
- Reproduce the confirmed `Date.now()` / `Blocking Route` prerendering error on `(app)` routes in Next.js 16.5.3 with `cacheComponents: true`.
- Inspect `next.config.ts`, `src/app/(app)/layout.tsx`, `src/lib/auth/session.ts`, `src/components/shell/*`, and all protected Server/Client components.
- Fix root causes (proper `connection()` / request-time boundaries, `cacheComponents` compatibility, deterministic rendering, no hydration mismatches).
- Verify every route (`/`, `/login`, `/dashboard`, `/issues`, `/issues/new`, `/issues/[id]`, `/work-orders`, `/intelligence`, `/analytics`, `/notifications`, `/settings`, `/admin/*`, `/assets/[id]`, `/report/qr/[token]`) in both `next dev` and `next start`.

### Phase 8.2 — Baseline Profiling & Performance Optimization (Auth, DB, Frontend)
- Measure baseline TTFB, cold/warm dev navigation, production build load/navigation, DB query counts per route, and bundle sizes in `PERFORMANCE_REPORT.md`.
- Optimize Supabase SSR auth (`getClaims()` / React `cache()` request-level deduplication so layout + page do not repeat `getUser()` + `profiles` + `campus_memberships` queries).
- Parallelize independent DB queries, add missing composite indexes if needed (via new versioned migration with dry run + approval), eliminate over-fetching, and optimize signed-URL generation.
- Keep `AppShell` stable across navigations, lazy-load heavy Recharts bundles where beneficial, and clean up Realtime subscriptions.

### Phase 8.3 — Complete Feature Audit & Module Repairs
- Audit every visible route, sidebar item, tab, button, form, modal, filter, search box, and toggle in `FEATURE_AUDIT.md`.
- Repair any incomplete or broken workflows across:
  - Auth & session flows
  - Report Issue (`/issues/new`)
  - Campus Issues (`/issues`, `/issues/[id]`)
  - Admin Triage & Dispatch (`/admin/issues`) & Technician Work Orders (`/work-orders`)
  - Buildings, Locations, Assets & QR Management (`/admin/locations`, `/assets/[id]`, `/report/qr/[token]`) — add edit/archive capabilities where missing
  - Staff & Role Management (`/admin/staff`) — add last-admin protection, inspect any leftover accounts
  - Campus Intelligence (`/intelligence`) & Analytics (`/analytics`)
  - Notifications & Announcements (`/notifications`, `/admin/announcements`)
  - Settings & Profile (`/settings`)

### Phase 8.4 — Dashboard, Global Search, Navigation & UI/UX Improvements
- Upgrade role-specific dashboards (Admin, Student/Faculty, Technician) with clickable metric cards, clear plain-English labels, date ranges, and empty states.
- Upgrade global search to support live debounced dropdown results across issues, buildings, locations, and assets (and full `/issues?q=...` navigation).
- Organize sidebar into clear groups (`Overview`, `Campus Maintenance`, `Administration`, `Account`).

### Phase 8.5 — Live Multi-Role E2E, Security, Regression & Production Verification
- Write and execute Playwright authenticated multi-role E2E tests (Student A, Student B, Faculty, Technician, Administrator) covering the full 17-step lifecycle + reopening + cross-account isolation + regression tests for `Date.now()` / hydration.
- Capture verification screenshots and document before/after performance results in `PERFORMANCE_REPORT.md` and `PROGRESS.md`.
- Run `npm run lint`, `npm run typecheck`, `npm run test:run`, `npm run build`, `npm run start` verification, and `npm run test:e2e`.
