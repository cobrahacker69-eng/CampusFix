# Phase 12 — Release Preparation & Portfolio Readiness Report

**Branch:** `phase-11-product-polish`  
**Date:** 2026-12-19  
**Target Deployment:** GitHub Portfolio + Vercel Hobby Free Tier + Supabase (`nbluaeeyhpdcskyiuwps`)

---

## 1. Executive Summary

Phase 12 prepared **CampusFix** for public GitHub portfolio publication and Vercel Hobby deployment without altering core UI design, resetting the database, or modifying the separate `MedInsight` project. All security audits, environment variable documentation, Vercel Hobby cron compatibility fixes, orphaned-membership query guards, production screenshots, README documentation, and final build/test suites passed cleanly.

---

## 2. Security & Git Hygiene Audit

| Check | Command / Inspection | Result |
| :--- | :--- | :--- |
| **Tracked `.env*` files** | `git ls-files .env*` | `.env.example` only (`.env.local` is untracked and gitignored) |
| **Source secret scan** | `git grep` for `sb_secret_`, `sb_publishable_`, `eyJhbGci`, `nbluaeeyhpdcskyiuwps`, personal strings, `BEGIN PRIVATE KEY` | **0 matches** in tracked files |
| **Git history secret scan** | `git log --all -S "sb_secret_"` and `git log --all -S "eyJhbGci"` | **0 matches** across commit history |
| **Ignored artifacts** | Verified `.gitignore` | Excludes `/node_modules`, `/.next/`, `/out/`, `/build`, `/coverage`, `/test-results`, `/playwright-report`, `.env*` (except `.env.example`), `.vercel`, `/supabase/.temp/` |

---

## 3. Vercel Hobby Compatibility & Free Scheduling Solution

- **Issue Found:** `vercel.json` previously used `"schedule": "*/15 * * * *"`, which exceeds Vercel Hobby's once-per-day cron limit and would fail Vercel Hobby deployment.
- **Fix Applied:**
  1. Updated `vercel.json` to `"schedule": "0 2 * * *"` (valid daily Vercel Hobby cron targeting `/api/cron/process-schedules`).
  2. Added `.github/workflows/schedule-cron.yml` (`*/30 * * * *` + `workflow_dispatch`) as a **$0 free-tier** higher-frequency scheduler calling `POST $APP_URL/api/cron/process-schedules` with `Authorization: Bearer $CRON_SECRET`. It safely skips with exit code `0` if `APP_URL` or `CRON_SECRET` are not configured in GitHub settings.
  3. Preserved authenticated administrator manual fallback execution on `/api/cron/process-schedules`.

---

## 4. Database Integrity Repair (`0009`) & Controlled Cleanup

- **Root Cause Fixed:** `prevent_membership_self_escalation()` in `0003_security_functions_and_triggers.sql` previously returned `NEW` on `BEFORE DELETE`, which evaluated to `NULL` and silently cancelled `DELETE` and `ON DELETE CASCADE` operations on `public.campus_memberships`.
- **Migration Applied (`0009_fix_membership_delete_trigger.sql`):**
  - Restored `RETURN OLD;` on `TG_OP = 'DELETE'`.
  - Restricted `auth.uid() IS NULL` bypass strictly to trusted backend/cascade roles (`postgres`, `supabase_admin`, `service_role`), rejecting anonymous requests.
  - Added `FOR UPDATE` locking on `public.campuses` and joined `profiles` + `auth.users` when verifying active administrators so concurrent demotions/deletions cannot remove the last active admin.
  - Blocked `campus_id` and `user_id` reassignment on `UPDATE`.
- **Controlled Cleanup & Live Verification (`CampusFix` / `nbluaeeyhpdcskyiuwps`):**
  - Removed **95** inventoried orphaned `campus_memberships` rows (`0` operational dependencies).
  - Verified final database counts: **`2` genuine `auth.users`**, **`2` `profiles`**, **`3` `campus_memberships`**, **`0` orphans**, with `CF-2026-1012`, `CF-2026-1008`, MSRIT infrastructure, and `audit_logs` preserved.
  - Live security tests passed: anon/student unauthorized deletion rejected, cross-campus deletion & transfer rejected, authorized campus admin deletion succeeded, and `auth.users` `deleteUser` cascaded cleanly with `0` orphan memberships.
- **UI Query Defense-in-Depth:** Added `profiles:user_id!inner(...)` filtering across staff, announcement, intelligence, assignment, and scheduler queries.

---

## 5. Production Environment Variables & Auth Redirect Requirements

Updated `.env.example` to document all required variables without exposing secrets:
- `NEXT_PUBLIC_APP_URL` — Set to `https://<your-vercel-domain>` in production (required for scannable QR links).
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` (or `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`)
- `SUPABASE_SERVICE_ROLE_KEY` (or `SUPABASE_SECRET_KEY`, server-only)
- `CRON_SECRET` — Random 32-byte hex secret (`openssl rand -hex 32`) shared between Vercel / GitHub Actions and `/api/cron/process-schedules`.
- `NEXT_PUBLIC_DEFAULT_CAMPUS_SLUG` (`northbridge-polytechnic` or `msrit-bengaluru`)
- `NEXT_PUBLIC_ENABLE_GOOGLE_OAUTH` (`false` unless configured)

**Supabase Auth Dashboard (Required Before Production Login/Reset):**
- **Site URL:** `https://<your-vercel-domain>`
- **Redirect URLs:**
  - `https://<your-vercel-domain>/auth/callback`
  - `https://<your-vercel-domain>/auth/reset-password`

---

## 6. Final Verification Results (Post-Final Code Edits)

| Verification | Result | Notes |
| :--- | :--- | :--- |
| `npm run lint` | **Passed** | 0 ESLint errors |
| `npm run typecheck` | **Passed** | `tsc --noEmit` 0 errors |
| `npm run test:run` | **Passed** | 10 test files, 36 unit & security tests passed |
| `npm run build` | **Passed** | Next.js `16.5.3` Turbopack compiled 42 route entries |
| `npm run test:e2e` | **Passed** | 8/8 Playwright tests passed (`chromium` + `mobile-chrome`) |
| Production Screenshots | **10/10 Clean** | Captured in `docs/screenshots/` with zero credentials/PII |

---

## 7. Remaining Blockers / External Prerequisites

1. **Public QR Scanning:** Localhost URLs cannot be scanned by external mobile phones until deployed to a public HTTPS origin (`NEXT_PUBLIC_APP_URL`).
2. **MSRIT Coverage:** 11 of 15 MSRIT buildings remain directory-only pending verified public coordinates; MSRIT equipment inventory starts at `0` until administrators register real assets.
3. **Live Database State:** `CampusFix (nbluaeeyhpdcskyiuwps)` is at migration `0009` with `0` orphaned memberships.

---

## 8. Branch Integration Plan (`phase-11-product-polish` → `main`)

Do **not** push or merge until you have reviewed the final local commit:

```powershell
# 1. Verify clean working tree on phase-11-product-polish
git status

# 2. Switch to main and merge with a non-fast-forward release commit
git checkout main
git merge --no-ff phase-11-product-polish -m "chore(release): integrate CampusFix Phases 1-12 for portfolio & Vercel deployment"

# 3. Run final sanity check on main (optional)
npm run typecheck; if ($?) { npm run test:run }
```

---

## 9. Step-by-Step GitHub Upload & Vercel Deployment Instructions

### Step A — Push to GitHub
1. Create an empty repository on GitHub (no README/license initialization).
2. Add remote and push `main`:
   ```powershell
   git remote add origin https://github.com/<your-username>/<your-repo>.git
   git push -u origin main
   ```
3. *(Optional for 30-min free cron)* In GitHub **Settings → Secrets and variables → Actions**:
   - Add **Variable** `APP_URL` = `https://<your-vercel-domain>`
   - Add **Secret** `CRON_SECRET` = same value used in Vercel.

### Step B — Deploy on Vercel (Hobby Free Tier)
1. Go to [vercel.com/new](https://vercel.com/new) and import your GitHub repository.
2. Add all environment variables from `.env.example` (`NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `CRON_SECRET`, `NEXT_PUBLIC_DEFAULT_CAMPUS_SLUG`, `NEXT_PUBLIC_ENABLE_GOOGLE_OAUTH`).
3. Click **Deploy**.
4. After deployment provides your `https://<project>.vercel.app` URL:
   - Update `NEXT_PUBLIC_APP_URL` in Vercel **Settings → Environment Variables** to that exact HTTPS URL and redeploy once so QR links use the live domain.
   - Add `https://<project>.vercel.app/auth/callback` and `https://<project>.vercel.app/auth/reset-password` to **Supabase → Authentication → URL Configuration**.
