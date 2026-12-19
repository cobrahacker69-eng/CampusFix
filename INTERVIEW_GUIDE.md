# CampusFix — Technical Interview Guide

## 1. 30-Second Introduction
"CampusFix is a full-stack smart campus maintenance intelligence platform I built using Next.js 16, React 19, TypeScript, and Supabase/PostgreSQL, modeled as an academic prototype for MSRIT. It replaces ad-hoc complaint channels with a centralized, auditable 8-stage repair lifecycle across four role-separated workspaces—Student, Faculty, Technician, and a single platform Administrator—backed by PostgreSQL Row-Level Security, private storage signed URLs, and a 5-layer Leaflet campus GIS explorer."

## 2. 2-Minute Project Explanation
"In most campuses, students report broken projectors or electrical faults over emails or WhatsApp, leading to duplicate tickets, lost accountability, and zero visibility into recurring building risks. CampusFix solves this with a centralized maintenance lifecycle: Students and Faculty submit location-aware issues (with guided 3-step reporting or QR room tags and trigram duplicate detection), the sole Administrator triages and dispatches eligible Technicians, Technicians accept work orders and upload private repair evidence, and only the Administrator can verify and close or reject and reopen a repair.

At the database layer, I wrote 13 additive PostgreSQL migrations with Row-Level Security, atomic `SECURITY DEFINER` RPCs for state transitions and work-order assignment, and a `platform_owner_config` trigger that guarantees only one Administrator can exist. I also built an interactive Leaflet GIS map with 5 information layers and verified OpenStreetMap building footprints, plus 54 automated Vitest and Playwright tests."

## 3. Architecture & Key Subsystems Walkthrough
- **Frontend & App Router (`src/app/`):** Next.js 16 App Router with `connection()` for request-time authenticated Server Components, keyed `AppShell` (`userId:campusId:role`), and `useCampusTheme` for instant DOM theme switching.
- **Database Schema (`supabase/migrations/0001`–`0013`):** 20+ normalized tables (`campuses`, `buildings`, `locations`, `assets`, `room_allocations`, `issues`, `work_orders`, `issue_status_history`, `repair_evidence`, `role_access_requests`, `notifications`, `audit_logs`, `platform_owner_config`).
- **Auth & Authorization:** Supabase Auth (Brevo custom SMTP) + `src/proxy.ts` (`getClaims()` local JWT check + `Cache-Control: private, no-store`) + `requireSessionContext()` (live Postgres `profiles`, `campus_memberships`, and `/auth/pending-approval` guard).
- **RLS & RPC Security:** `app.is_campus_admin()`, `app.is_campus_member()`, `app.is_assigned_technician()`, `transition_issue_status()`, `review_role_access_request()`, and `get_sanitized_issue_history()`.
- **GIS Mapping (`src/components/map/`):** Leaflet + OSM tiles/GeoJSON polygons, 5 toggleable layers (Directory, Maintenance Activity, Facilities, Equipment, Hotspots), room search, and fallback tile handling.

## 4. Real Engineering Challenges & How They Were Solved
1. **Stale Cross-Tab Identity in Next.js App Router Layouts:**
   - *Problem:* Next.js App Router parent layouts (`src/app/(app)/layout.tsx`) do not re-execute on client-side `<Link>` navigations, while child `page.tsx` routes re-fetch with updated cookies—causing an old Administrator header to appear over a newly signed-in Technician dashboard.
   - *Fix:* Keyed `<AppShell>` by `${userId}:${campusId}:${role}`, added `BroadcastChannel` + `localStorage` cross-tab sync (`src/lib/auth/session-sync.ts`), `/api/auth/session-check`, local-scope `signOut({ scope: "local" })`, and `private, no-store` headers in `src/proxy.ts`.
2. **Direct Supabase REST Exposure of Internal Notes:**
   - *Problem:* Even after stripping `workOrders` in `/api/issues/[id]`, `0004_rls_policies.sql` still allowed reporters to `SELECT` `work_orders` and `issue_status_history` directly via PostgREST.
   - *Fix:* Migration `0013` restricted `work_orders_select`, `evidence_select`, and `history_select` to staff/assigned technicians (and `CLOSED` evidence for reporters) and introduced `get_sanitized_issue_history()` (`SECURITY DEFINER`, `SET search_path = ''`) for safe reporter timelines.
3. **Environment-Aware Email Verification Redirects:**
   - *Problem:* Wildcard origin checks are unsafe, while hardcoded production URLs broke `localhost` verification links.
   - *Fix:* Implemented `src/lib/auth/origin.ts` with an explicit trusted-host allowlist (`localhost`, `127.0.0.1`, `campus-fix-pied.vercel.app`, `NEXT_PUBLIC_APP_URL`) and `/auth/callback` supporting both PKCE `code` and `token_hash` OTP flows.
4. **Privilege-Gated Staff Registration:**
   - *Problem:* Technician/Faculty applicants needed dedicated registration without gaining immediate privileged roles or landing in a Student dashboard.
   - *Fix:* Stored non-authoritative `pending_access_request` metadata at signup, auto-created `PENDING` rows in `role_access_requests` upon email verification, and enforced a server-side redirect in `requireSessionContext()` to `/auth/pending-approval`.

---

## 5. 30 Project-Specific Interview Questions & Answers

1. **Why did you use Next.js 16 App Router with `connection()`?** — Next.js 16 Cache Components require `connection()` before request-time cookie/auth reads so `Date.now()` inside Supabase's client never triggers prerender errors.
2. **How do you prevent client-side privilege escalation?** — UI hides links, API routes check `ctx.role`, and PostgreSQL RLS + `SECURITY DEFINER` RPCs re-verify `auth.uid()` and `campus_memberships` independently.
3. **How is the Single-Administrator rule enforced?** — `platform_owner_config` (RLS `USING (FALSE)`) + `BEFORE INSERT OR UPDATE` trigger `enforce_single_administrator()` on `campus_memberships`, plus API & UI guards.
4. **Why use `SECURITY DEFINER` RPCs for `transition_issue_status`?** — It guarantees atomic updates across `issues`, `work_orders`, `issue_status_history`, `notifications`, and `audit_logs` in a single transaction with `FOR UPDATE` row locking.
5. **What does `SET search_path = ''` do on `SECURITY DEFINER` functions?** — Prevents search-path hijacking by requiring explicit schema qualification (`public.`, `app.`) on every table and function call.
6. **How did you fix stale `AppShell` headers across tabs?** — Keyed `<AppShell>` by `${userId}:${campusId}:${role}`, added `BroadcastChannel`/`storage` listeners, `focus`/`pageshow` checks against `/api/auth/session-check`, and full-screen transition masking.
7. **Why use `signOut({ scope: "local" })` instead of default `signOut()`?** — Default `signOut()` revokes refresh tokens globally across all devices/browsers; `scope: "local"` terminates only the current browser session.
8. **How do you prevent browser Back button from showing cached dashboards after logout?** — `src/proxy.ts` sets `Cache-Control: private, no-store, max-age=0, must-revalidate` on protected routes and logout uses `window.location.replace()`.
9. **How do you protect internal technician dispatch notes from Students?** — `GET /api/issues/[id]` strips `workOrders` and filters `!is_internal` comments, and migration `0013` blocks direct PostgREST `SELECT` on `work_orders` and `issue_status_history` for non-staff.
10. **How do reporters still see their status timeline if `history_select` is staff-only?** — Through `public.get_sanitized_issue_history(p_issue_id)`, which checks campus membership and returns standardized `REPORTER_STATUS_NOTES` without internal reasons or actor PII.
11. **What happens when an Administrator rejects a repair?** — `transition_issue_status` moves the issue to `REOPENED`, returns the active `work_order` to `IN_PROGRESS`, notifies the technician, and shows `"Additional repair work is currently underway"` to the reporter.
12. **How do you prevent duplicate work orders?** — `assign_work_order` locks the issue row (`FOR UPDATE`) and marks prior active work orders `REASSIGNED` before inserting the new assignment.
13. **How does duplicate issue detection work?** — Normalizes text, filters by campus/building, and uses PostgreSQL `pg_trgm` similarity + category/location matching via `/api/issues/duplicates`.
14. **How do you handle hostel/residential privacy?** — `is_privacy_restricted` masks room details from peers in public directories/maps and enforces `isOwner || isStaff` checks in `/api/issues/[id]` and `get_sanitized_issue_history()`.
15. **How are uploaded photos and repair evidence secured?** — Stored in private Supabase Storage buckets (`issue-attachments`, `repair-evidence`) with MIME/magic-byte validation and short-lived (`1800s`) signed URLs issued only to authorized viewers.
16. **Why does `evidence_select` check `i.status = 'CLOSED'` for reporters?** — So reporters never see unverified or rejected repair photos while a repair is still under review or reopened.
17. **How does Technician/Faculty registration work without granting immediate privileges?** — `signUp()` stores request details in metadata; `/auth/callback` calls `ensurePendingAccessRequestFromMetadata()` to insert a `PENDING` row in `role_access_requests`, and `requireSessionContext()` redirects pending users to `/auth/pending-approval`.
18. **How do you prevent open redirects in `/auth/callback`?** — `sanitizeNextPath()` enforces relative paths starting with `/`, and `getTrustedServerOrigin()`/`getTrustedClientOrigin()` validate origins against an explicit allowlist (`localhost`, `127.0.0.1`, `campus-fix-pied.vercel.app`, `NEXT_PUBLIC_APP_URL`).
19. **Why did you remove wildcard `*.vercel.app` from `origin.ts`?** — Any attacker can deploy a site on `*.vercel.app`; explicit host matching prevents untrusted preview domains from being accepted in forwarded headers.
20. **How did you solve Supabase's built-in 2-emails/hour limit?** — Configured Brevo custom SMTP in Supabase Auth and updated `auth-panel.tsx` to handle `HTTP 429` errors clearly without fabricating retry timers.
21. **How does `useCampusTheme` achieve sub-10ms theme switching?** — Applies semantic CSS tokens immediately to `document.documentElement` and `localStorage`, persisting to `user_preferences` asynchronously without blocking UI.
22. **How is multi-campus isolation enforced?** — Every operational table carries `campus_id`, APIs scope queries by `ctx.campus.id`, and RLS policies check `app.is_campus_member(campus_id)` / `app.is_campus_admin(campus_id)`.
23. **How do you prevent formula injection in CSV exports?** — Prefixing cells starting with `=`, `+`, `-`, `@`, `\t`, or `\r` with a single quote before RFC-4180 quoting.
24. **How did you keep MSRIT campus data factual?** — Only imported 15 verified buildings, 4 OSM-verified building footprints/coordinates, 18 rooms, and 10 documented capacities; unverified buildings are marked `Directory Only` with zero fabricated coordinates.
25. **Why does `src/proxy.ts` use `getClaims()` instead of `getUser()`?** — `getClaims()` verifies the JWT locally via JWKS, avoiding a 400ms+ Auth HTTPS round-trip on every navigation while Server Components still verify live `campus_memberships` in Postgres.
26. **How are notifications delivered and scoped?** — Database triggers/RPCs and API handlers insert campus- and user-scoped rows into `notifications`; `NotificationBell` keys by `${userId}:${campusId}` and subscribes via Supabase Realtime `postgres_changes`.
27. **How do you prevent self-approval or cross-campus approval of access requests?** — `review_role_access_request()` RPC locks the row `FOR UPDATE`, checks `app.is_campus_admin(v_req.campus_id)`, and rejects `v_req.user_id = v_reviewer`.
28. **How is archival handled without losing audit history?** — `POST /api/issues/[id]/archive` sets `is_archived`, `archived_at`, and `archived_reason` on `issues` and appends an immutable `audit_logs` record.
29. **How did you test multi-user concurrency without exhausting email quotas?** — Used 6 isolated Playwright browser contexts with `@campusfix.test` fixtures, Admin API OTP/magiclink sessions for the sole owner, and explicit `finally` cleanup.
30. **What would you improve next in v2.0?** — Add 3D architectural building models on the MSRIT map, automated SLA escalation emails via Brevo, and multi-campus super-admin delegation if an institution scales beyond one owner.
