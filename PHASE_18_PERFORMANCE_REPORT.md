# CampusFix — Phase 18 Performance & Build Report

## 1. Production Build (`next build` — Observed)

- **Compiler:** Next.js 16.5.3 (Turbopack) with Cache Components & Partial Prefetching enabled.
- **Compilation:** `2.4s`
- **TypeScript check (`next build`):** `6.6s`
- **Static & Partial Prerender generation:** `45/45` route entries generated in `1582ms`.
- **Total routes:** `45` App Router endpoints (static, partial-prerendered, and dynamic API routes including `/api/issues/[id]/archive`).

## 2. Architecture & Caching Safeguards

- Private per-user data (notifications, personal reports, work orders, role access requests) is never cached across sessions or campuses.
- Client-side theme switching and role-tab state resets execute immediately in the browser without waiting on Supabase round trips.
- Notification emissions for `NEW_ISSUE_REPORTED`, `NEW_ACCESS_REQUEST`, and `WORK_ORDER_PROGRESS` execute as targeted campus-scoped queries without blocking primary UI state transitions.
