# CampusFix — Authentication Hotfix Acceptance Report

## 1. Confirmed Root Causes (Defects A–F)

| Defect | Location | Root Cause | Permanent Fix |
|---|---|---|---|
| **A & B** | `src/components/auth/auth-panel.tsx` | `handleSignIn()` caught `/api/auth/memberships` errors and fell through to `window.location.replace(redirectTarget)` on non-OK/empty/timeout responses | Replaced with fail-closed `POST /api/auth/portal-login` + deterministic `AuthFlowState` machine; never redirects unless `status === "authorized"` and `role === selectedRole` |
| **C** | `src/components/auth/auth-panel.tsx` | `fetch("/api/campus/switch")` result was not checked before redirecting | Server-side `portal-login` validates and persists `user_preferences.active_campus_id` to MSRIT before returning `200`; clears session & returns `500` on failure |
| **D** | `src/components/auth/auth-panel.tsx` | `supabase.auth.signInWithPassword()` mutated browser cookies *before* role validation, leaving wrong-role sessions active (e.g., Technician in Faculty portal) | `POST /api/auth/portal-login` validates role server-side and immediately calls `supabase.auth.signOut({ scope: "local" })` on `ROLE_MISMATCH`, `NO_MEMBERSHIP`, or failure |
| **E** | `src/app/api/auth/memberships/route.ts` | Returned `activeCampusId: prefs?.active_campus_id ?? null` without MSRIT fallback | Aligned `activeCampusId` resolution to MSRIT-first matching `getSessionContext()` + `Cache-Control: private, no-store` |
| **F** | `src/app/login/page.tsx` | Rendered `<ActiveSessionCard>` and `<AuthPanel>` simultaneously when signed in | Renders `<ActiveSessionCard>` exclusively when `session` exists; user must explicitly click **Switch Account** before another form renders |

## 2. Existing Real Account Membership Audit (Preserved)

| Account | Authorized Role | Campus | Access Request | Verified |
|---|---|---|---|---|
| **Khushal Soni** | `ADMINISTRATOR` (sole owner) | `msrit-bengaluru` | N/A | Yes |
| **Khus** | `STUDENT` | `msrit-bengaluru` | None | Yes |
| **Rohit Sharma** | `TECHNICIAN` (`Electrical & AV Maintenance`) | `msrit-bengaluru` | `APPROVED` (`TECH-001`) | Yes |
| **Priya Sharma** | `FACULTY` (`AI & DS`) | `msrit-bengaluru` | `APPROVED` (`FAC-001`) | Yes |

## 3. Sequential Mobile Chrome (`390×844`) Authentication Matrix

Verified sequentially in the **same** Playwright mobile browser context (`task-2436` -> `PHASE23_MATRIX_PASS`):

| Account Role | Selected Portal | Outcome | Session Cookie After Attempt |
|---|---|---|---|
| `TECHNICIAN` | Student | **Rejected (`403`)** — `"This account is authorized for the Technician workspace, not Student. Please select the correct role."` | `authenticated: false` |
| `TECHNICIAN` | Faculty | **Rejected (`403`)** — exact mismatch message | `authenticated: false` |
| `TECHNICIAN` | Technician | **Authorized (`200`)** -> `TECHNICIAN workspace`, sign out, Back blocked | Cleared on sign-out |
| `TECHNICIAN` | Administrator | **Rejected (`403`)** — exact mismatch message | `authenticated: false` |
| `FACULTY` | Student | **Rejected (`403`)** — exact mismatch message | `authenticated: false` |
| `FACULTY` | Faculty | **Authorized (`200`)** -> `FACULTY workspace`, sign out, Back blocked | Cleared on sign-out |
| `FACULTY` | Technician | **Rejected (`403`)** — exact mismatch message | `authenticated: false` |
| `FACULTY` | Administrator | **Rejected (`403`)** — exact mismatch message | `authenticated: false` |
| `STUDENT` | Student | **Authorized (`200`)** -> `STUDENT workspace`, sign out, Back blocked | Cleared on sign-out |
| `STUDENT` | Faculty | **Rejected (`403`)** — exact mismatch message | `authenticated: false` |
| `STUDENT` | Technician | **Rejected (`403`)** — exact mismatch message | `authenticated: false` |
| `STUDENT` | Administrator | **Rejected (`403`)** — exact mismatch message | `authenticated: false` |
| `ADMINISTRATOR` | Administrator | **Authorized** (`Khushal Soni` -> `ADMINISTRATOR workspace` on MSRIT, `/login` shows `ActiveSessionCard` only) | Isolated |

- **Additional Fail-Closed Checks Passed:** Simulated `HTTP 500` on `/api/auth/portal-login` stayed on `/login`; inactive Technician membership rejected (`403 No active MSRIT campus membership`).
- **Physical Android Chrome Manual Checklist:**
  1. Open `https://campus-fix-pied.vercel.app/login` (after deployment) on Android Chrome.
  2. Select **Faculty** tab -> enter **Rohit Sharma** (Technician) credentials -> confirm rejection banner (`authorized for the Technician workspace, not Faculty`) and confirm navigating to `/dashboard` redirects to `/login`.
  3. Click **Select Technician Portal →** -> sign in as **Rohit Sharma** -> verify `TECHNICIAN workspace` -> **Sign out** -> sign in as **Priya Sharma** under **Faculty** -> verify `FACULTY workspace`.
