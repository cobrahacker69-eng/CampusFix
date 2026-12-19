# CampusFix — Single-Campus (MSRIT-Exclusive) Migration Report

## 1. Pre-Migration Backup & Rollback Plan

- **Backup File (outside Git repo):** `C:\Users\erson\.gemini\antigravity\brain\147653ab-3822-4115-ab5e-cbf8af13dd48\scratch\backups\pre-northbridge-removal-1797689320325.json`
- **Rollback Plan:** `C:\Users\erson\.gemini\antigravity\brain\147653ab-3822-4115-ab5e-cbf8af13dd48\scratch\rollback-0014.sql`
- **Migration Applied:** `supabase/migrations/0014_msrit_single_campus.sql` (`npx supabase db push --linked --yes` -> exit `0` on `nbluaeeyhpdcskyiuwps`).

## 2. Northbridge Demo-Campus Removal Summary

| Record Type | Northbridge Count Removed | Notes / Preservation |
|---|---|---|
| `campuses` | `1` (`northbridge-polytechnic`) | `msrit-bengaluru` is now the sole active campus |
| `buildings` | `6` | All `15` MSRIT buildings preserved |
| `locations` | `8` | All `18` MSRIT rooms/facilities preserved |
| `departments` | `6` | All `14` MSRIT departments preserved |
| `issue_categories` | `11` | All `15` MSRIT categories preserved |
| `assets` | `6` | Preserved on MSRIT |
| `notifications` | `23` | Northbridge-scoped only |
| `campus_memberships` | `1` | `Khushal Soni`'s Northbridge row only; MSRIT `ADMINISTRATOR` membership preserved |
| `issues` / `work_orders` / `role_access_requests` | `0` | Zero non-owner accounts affected |
| `audit_logs` | `0` deleted | All `159` historical Northbridge audit entries preserved with `historical_campus_slug: 'northbridge-polytechnic'` in `metadata`, plus `1` `NORTHBRIDGE_DEMO_CAMPUS_REMOVED` audit record |

## 3. Application & Database Enforcement

- `public.handle_new_user()` binds all future signups exclusively to `msrit-bengaluru` (`STUDENT` role).
- Removed campus selection dropdowns from Student/Technician/Faculty registration (`src/components/auth/auth-panel.tsx`), desktop/mobile sidebar campus-switchers (`src/components/shell/app-shell.tsx`), and validators (`src/lib/validators/auth.ts`, `src/app/api/auth/access-requests/route.ts`).
- Preserved the independent academic prototype disclaimer for Ramaiah Institute of Technology (MSRIT).
