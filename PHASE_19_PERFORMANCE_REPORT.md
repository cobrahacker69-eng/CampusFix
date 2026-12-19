# CampusFix — Phase 19 Performance Report

- **Production Build (`next build`):** `46` App Router route entries compiled (`8.1s` compile, `16.1s` TypeScript, `1682ms` static/partial-prerender generation).
- **Session Check Endpoint (`/api/auth/session-check`):** Lightweight local-JWT + active-membership verification runs only on cross-tab auth events, `focus`, `pageshow`, and `visibilitychange` (with `AbortController` deduplication), avoiding redundant round trips during normal navigation.
- **Keyed Shell Remounting:** Keying `AppShell` and `NotificationBell` by `${userId}:${campusId}:${role}` eliminates stale state without extra polling.
