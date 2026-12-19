# Phase 18 — Centralized Maintenance Workflow & Single Administrator Implementation Plan

**Target Platform:** CampusFix (`https://campus-fix-pied.vercel.app`, Supabase `nbluaeeyhpdcskyiuwps`)  
**Date:** 2026-12-19

## Execution Stages
- **Phase 18.1 — Audit & Checkpoint:** Verified live memberships (`Khushal Soni` is the sole `ADMINISTRATOR` across both campuses; `Alex` is `STUDENT`; `rohit` is `TECHNICIAN` on MSRIT; `Tech Tester` is inactive).
- **Phase 18.2 — Migration `0012` & Single-Administrator Enforcement:** Dynamic `platform_owner_config` table (no hardcoded personal UUIDs in source), `enforce_single_administrator()` trigger with privileged-context-only recovery (`current_user IN ('postgres', 'supabase_admin')`), `role_access_requests` restricted to `('TECHNICIAN', 'FACULTY')`, `issues` archival columns, and centralized `transition_issue_status()`.
- **Phase 18.3 — Authentication & Simultaneous Accounts:** Remove `ADMINISTRATOR` from public request flows, verify multi-context session isolation, explain normal browser-profile cookie sharing vs isolated browser contexts, and preserve `/login` active-session controls.
- **Phase 18.4–18.6 — Four Workspaces, Centralized Lifecycle, Archival & Notifications:** Enforce Admin-only repair verification/closure/archival/restoration, Technician-scoped work orders, Student/Faculty reporting-only permissions, and full event-driven notifications across all 9 lifecycle events.
- **Phase 18.7–18.9 — Map, Performance, Security & Multi-User Verification:** Independent Playwright contexts for 1 Administrator + 2 Students + 2 Technicians + 2 Faculty, plus `lint`, `typecheck`, `test:run`, `build`, `test:e2e`, and documentation.
