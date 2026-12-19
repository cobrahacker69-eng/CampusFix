# CampusFix — Phase 20 Performance Report

- **Production Build (`next build`):** `47` App Router route entries compiled (`2.4s` compile, `6.6s` TypeScript, `2.9s` static/partial-prerender generation).
- **Auth & Session Efficiency:**
  - `AuthPanel` (`mode === "request"`) checks `supabase.auth.getSession()` locally before querying `/api/auth/access-requests`, eliminating unnecessary `getUser()` HTTPS round trips for unauthenticated visitors.
  - `AppShell` cross-tab sync uses `BroadcastChannel` + `storage` events + `/api/auth/session-check` (`getClaims()` + Postgres) with `AbortController` deduplication.
- **Dashboard Parallelism:** Administrator pending-action counts (`role_access_requests`) run inside the existing `Promise.all` batch in `DashboardPage`.
