# First Administrator & Staff Provisioning Guide

CampusFix enforces strict least-privilege registration:
- Public account creation (`/`) always assigns the `STUDENT` role at the database trigger level (`public.handle_new_auth_user`).
- Client payloads cannot specify or elevate roles.
- Row Level Security + `trg_prevent_membership_escalation` reject self-elevation attempts.

## Creating the First Administrator

1. Ensure your Supabase project has executed all SQL migrations in `supabase/migrations/` and at least one campus exists (e.g., via `supabase/seed.sql` or your production campus insert).
2. Configure `.env.local` (or shell environment) with:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY` (keep server-side only; never commit)
3. Run the bootstrap script:
   ```bash
   node scripts/bootstrap-admin.mjs --email facilities-admin@youruniversity.edu --name "Facilities Director" --campus northbridge-polytechnic --role ADMINISTRATOR
   ```
4. If the user does not yet exist, the script generates a high-entropy random one-time password and marks the email verified. Sign in immediately and rotate the password via `/settings`.

## Provisioning Subsequent Faculty, Technicians, and Admins

Once the first administrator signs in, they can provision verified campus members into `FACULTY`, `TECHNICIAN`, or `ADMINISTRATOR` roles directly inside **Admin → Staff & Roles** (`/admin/staff`), with every role change recorded in `audit_logs`.
