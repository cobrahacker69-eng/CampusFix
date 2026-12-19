# CampusFix — Phase 20 Security Report

- **Reporter Data Isolation (`GET /api/issues/[id]`):**
  - `workOrders` returns `[]` for non-staff (`!isAdmin && !isAssignedTech`).
  - `comments` excludes `is_internal = true` notes for non-staff.
  - `history` maps `reason` to `REPORTER_STATUS_NOTES` for non-staff so internal dispatch instructions and rejected repair notes are never leaked via API or UI.
  - `repair_evidence` signed URLs are issued only to staff or to the reporter after `status === "CLOSED"`.
- **Origin & Redirect Hardening (`src/lib/auth/origin.ts`):**
  - Removed wildcard `*.vercel.app` trust; `EXPLICIT_TRUSTED_HOSTS` allows only `localhost`, `127.0.0.1`, `campus-fix-pied.vercel.app`, and `NEXT_PUBLIC_APP_URL` host.
  - Rejects `x-forwarded-host` values containing `/` or `@` or untrusted hosts.
- **Single-Administrator & Pending-Approval Enforcement:**
  - `platform_owner_config` + `enforce_single_administrator()` trigger + `requireSessionContext()` pending-approval redirect remain active and verified.
