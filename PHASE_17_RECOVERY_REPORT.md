# Phase 17 — Production Recovery & User Experience Report

**Target Production Deployment:** `https://campus-fix-pied.vercel.app`  
**Supabase Project:** `CampusFix` (`nbluaeeyhpdcskyiuwps`, migrations `0001`–`0010`)  
**Date:** 2026-12-19

---

## 1. Completed Fixes

### 17.1 — Campus Registration & Selection
- **Root Causes Fixed:**
  - Removed hardcoded `"Northbridge Polytechnic University"` default in [`src/components/auth/auth-panel.tsx`](src/components/auth/auth-panel.tsx) and added a Campus selector (`CAMPUS_OPTIONS`) defaulting to **Ramaiah Institute of Technology (MSRIT Prototype)** (`msrit-bengaluru`), with Northbridge explicitly labeled as a fictional demo campus.
  - Updated [`src/lib/validators/auth.ts`](src/lib/validators/auth.ts) (`signUpSchema`) with `campusSlug` defaulting to `"msrit-bengaluru"`.
  - Applied additive migration [`supabase/migrations/0010_fix_signup_campus_selection.sql`](supabase/migrations/0010_fix_signup_campus_selection.sql) updating `handle_new_auth_user()` to honor validated active `campus_id`/`campus_slug` metadata, default to `'msrit-bengaluru'`, set `user_preferences.active_campus_id`, populate `campus_identifier`, `campus_department`, and `campus_academic_year` on `campus_memberships`, and strictly enforce `role = 'STUDENT'`.
  - Added authorized administrator campus membership provisioning/correction (`POST /api/admin/staff`) and UI card in [`src/components/admin/staff-admin-client.tsx`](src/components/admin/staff-admin-client.tsx) with `audit_logs` tracking.

### 17.2 — Interactive Map Repair
- Removed `basemaps.cartocdn.com` tile URLs (which rendered `API KEY REQUIRED` watermarks) from [`src/components/map/leaflet-map-inner.tsx`](src/components/map/leaflet-map-inner.tsx).
- Configured authorized OpenStreetMap tiles (`https://tile.openstreetmap.org/{z}/{x}/{y}.png`) with CSS dark-theme rendering (`.campusfix-dark-tiles` in [`src/app/globals.css`](src/app/globals.css)) and `tileerror` fallback banner.
- Added a clearly labeled **Fictional Demonstration Campus Schematic & Directory** in [`src/components/map/campus-map-client.tsx`](src/components/map/campus-map-client.tsx) for `northbridge-polytechnic`, while preserving all 5 map layers, room search, facility filters, fullscreen, and administrator coordinate verification shortcuts for MSRIT.

### 17.3–17.4 — Complete Student Workspace & Role Parity
- Updated [`src/components/shell/app-shell.tsx`](src/components/shell/app-shell.tsx) so `STUDENT` users have access to:
  - Dashboard (`/dashboard`), Campus Map (`/map`), Notifications (`/notifications`), **Campus Notices** ([`src/app/(app)/announcements/page.tsx`](src/app/(app)/announcements/page.tsx)), Report Issue (`/issues/new`), Campus Issues (`/issues`), **Campus Intelligence** ([`src/app/(app)/intelligence/page.tsx`](src/app/(app)/intelligence/page.tsx)), **Analytics & Reports** ([`src/app/(app)/analytics/page.tsx`](src/app/(app)/analytics/page.tsx) with personal reporting summary), and Settings (`/settings`).
- Preserved strict RLS, admin-only routes (`/admin/*`), and technician-only technician-list isolation (`technicians={[]}` for non-admins in Intelligence).

### 17.7 — Four-Role Authentication Experience
- Added 4 selectable, keyboard-accessible role cards (`Student`, `Administrator`, `Technician`, `Faculty`) to [`src/components/auth/auth-panel.tsx`](src/components/auth/auth-panel.tsx) and [`src/components/landing/welcome-experience.tsx`](src/components/landing/welcome-experience.tsx).
- Dynamically adapts heading, description, and public registration availability (`STUDENT` only; privileged roles display administrator-provisioning guidance).
- Added [`src/app/api/auth/memberships/route.ts`](src/app/api/auth/memberships/route.ts) for post-login membership validation with friendly **Workspace Role Mismatch** guidance and one-click authorized workspace entry.

---

## 2. Feature Preservation Matrix

| Module / Capability | Status | Notes |
| :--- | :--- | :--- |
| Public Landing & 4-Role Auth | **Preserved & Upgraded** | 4 role tabs + role cards + MSRIT default signup |
| Administrator Triage, Staff, Locations, QR, Announcements | **Preserved & Upgraded** | Added `POST /api/admin/staff` campus membership correction |
| Technician Work Orders & Repair Evidence | **Preserved** | Unchanged RLS & state-machine enforcement |
| Student Workspace | **Upgraded** | Added Intelligence, Analytics, and Campus Notices |
| Interactive MSRIT Campus Map | **Repaired** | Real OSM tiles in light/dark mode (`hasCarto: false`, `11` tiles loaded) |
| QR Generation & Routing | **Preserved** | Uses `NEXT_PUBLIC_APP_URL` in production |
| Instant Theme Switching | **Preserved** | `useCampusTheme` immediate DOM toggle |

---

## 3. Verification Results (Local Production Build + Live Supabase `0010`)

- `npm run lint`: Passed (`0` errors)
- `npm run typecheck` (`next typegen && tsc --noEmit`): Passed (`0` errors)
- `npm run test:run`: **10 files, 37 unit tests passed** (Vitest)
- `npm run build`: Compiled **44 route entries** (`Next.js 16.5.3` Turbopack)
- `npm run test:e2e`: **8/8 Playwright tests passed** (`chromium` + `mobile-chrome`)
- Live Phase 17 Verification (`verify-phase17-local.mjs`):
  - Migration `0010` signup without `campus_slug` bound to **`msrit-bengaluru`** (`STUDENT`, `user_preferences.active_campus_id = msrit.id`).
  - Role-mismatch detection (`Student` signing in via `Administrator` tab) rendered `Workspace Role Mismatch` and routed to Student Dashboard.
  - All Student Workspace routes (`/dashboard`, `/map`, `/intelligence`, `/analytics`, `/announcements`, `/issues`, `/issues/new`, `/notifications`, `/settings`) rendered live data; `/admin/staff` remained blocked.
  - MSRIT Dark Mode map visually verified with `11` loaded `tile.openstreetmap.org` tiles and `0` CARTO tiles.
  - Disposable `p17-*` fixtures cleaned up completely (`0` leftover test accounts).

---

## 4. Unresolved Limitations / Pending Production Steps

1. **Production Deployment Pending:** All Phase 17 code changes are verified locally and committed to `main` (`0010` applied on Supabase); awaiting user approval to `git push origin main` and trigger Vercel redeployment.
2. **Real Inbox Email Delivery & Physical Phone QR Scan:** Require manual verification after production deployment.

## Phase 17.8 & 17.9 Addendum (2026-12-19)

- **Migration `0011_access_requests_and_perf_indexes.sql`:** Applied to `CampusFix` (`nbluaeeyhpdcskyiuwps`). Added `role_access_requests` (requiring verified `user_id`, unique pending index, and atomic `review_role_access_request()` RPC blocking self-approval, cross-campus approval, and duplicate approvals), `buildings.footprint_geojson`/`footprint_source`/`footprint_verified_at`, and composite indexes for `notifications` and `work_orders`.
- **Auth & Performance:** Added `Request Access` workflow for `ADMINISTRATOR`, `TECHNICIAN`, and `FACULTY` roles, complete form/error/pending-request reset on role switching, `Access Requests` review panel in `/admin/staff`, and fast local JWT `getClaims()` validation in `src/lib/auth/session.ts`.
- **Final Verification:** `lint` (0 errors), `typecheck` (0 errors), `test:run` (10 files, 38 tests), `build` (45 routes), `test:e2e` (8/8 Playwright tests), and live Phase 17.8/17.9 checks all passed with `0` leftover test fixtures.
