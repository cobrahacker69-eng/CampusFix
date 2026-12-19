# CampusFix — Phase 18 Security Report

## 1. Single-Administrator Database & API Enforcement

- **Migration `0012_single_admin_and_centralized_lifecycle.sql`:**
  - Created `public.platform_owner_config` (RLS enabled with `USING (FALSE)` so no client/authenticated API can read or mutate it) populated dynamically from the existing active `ADMINISTRATOR` membership (`unique_admin_users = 1`).
  - Added `enforce_single_administrator()` `BEFORE INSERT OR UPDATE OF role ON public.campus_memberships` trigger blocking any `ADMINISTRATOR` assignment for non-owner UUIDs unless executed by `postgres`/`supabase_admin` with `app.allow_owner_recovery = 'on'`.
  - Restricted `role_access_requests.requested_role` via `CHECK (requested_role IN ('TECHNICIAN', 'FACULTY'))`.
  - Hardened `transition_issue_status()` so `CLOSED` and `REOPENED` require `ADMINISTRATOR` role, preventing reporters or technicians from closing/reopening official records.
- **API & UI Controls:**
  - `POST /api/auth/access-requests`: rejects `ADMINISTRATOR` (`400`) and notifies campus `ADMINISTRATOR`s (`NEW_ACCESS_REQUEST`).
  - `POST /api/admin/staff` and `PATCH /api/admin/staff`: reject creating or promoting any non-owner to `ADMINISTRATOR` (`403`).
  - `POST /api/issues/[id]/archive`: `ADMINISTRATOR`-only archival/restoration with `audit_logs` recording.
  - `src/lib/issues/state-machine.ts`: `CLOSED` and `REOPENED` restricted to `ADMINISTRATOR`.
  - Auth UI (`src/components/auth/auth-panel.tsx`, `src/app/login/page.tsx`, `src/components/auth/active-session-card.tsx`): `ADMINISTRATOR` shows `Owner Sign In` only with `Request Access` disabled.

## 2. Multi-Session Isolation & Cookie Handling

- Authentication relies on HTTP-only / `@supabase/ssr` cookies scoped to the browser profile (`sb-<ref>-auth-token`), with no `localStorage`/`sessionStorage` token workarounds.
- `/login` displays explicit **Continue to Dashboard**, **Switch Account**, and **Sign Out** actions when an active session exists and notes that separate browser profiles or incognito/private windows are required for simultaneous multi-user testing on the same machine.
- Verified simultaneously across 6 independent Playwright browser contexts (`1` sole `ADMINISTRATOR` via magiclink OTP + `1` `STUDENT` + `2` `TECHNICIAN` + `2` `FACULTY` contexts) without session interference or cross-user leakage.

## 3. Live Security Verification Results (Observed)

- `unique_admin_users`: `1` (verified before and after test cleanup).
- Direct DB `campus_memberships` update to `ADMINISTRATOR` for non-owner: **Rejected by trigger**.
- `POST /api/auth/access-requests` with `requestedRole: "ADMINISTRATOR"`: **Rejected (`400`)**.
- Cross-technician work order mutation (`Tech 1` -> `Tech 2` work order): **Rejected (`404` via RLS / `403`)**.
- Non-admin issue closure (`Student` -> `CLOSED`): **Rejected (`403`)**.
- Disposable `p18-*` test fixtures cleaned up after run; `auth_users: 4`, `memberships: 6`, `unique_admin_users: 1` preserved.
