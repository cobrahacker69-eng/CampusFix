# CampusFix — Phase 19.2 Controlled Database Reset Report

## 1. Target Verification & Backup

- **Supabase Project Verified:** `CampusFix` (`nbluaeeyhpdcskyiuwps`). No other project was touched.
- **Pre-Reset Backup:** Exported prior to deletion to `C:\Users\erson\.gemini\antigravity\brain\147653ab-3822-4115-ab5e-cbf8af13dd48\scratch\backups\pre-phase19-reset-1797669167124.json` (outside the Git repository).
- **Backup Scope & Restore Limitations:** The JSON backup captures all public schema table rows, auth user metadata, and storage object path inventories. Supabase Auth password hashes and raw storage binary blobs are not exported via the REST Admin API.

## 2. Executed Deletion & Preservation Summary

| Category | Action | Count / Details |
|---|---|---|
| Non-owner Auth Users | **Deleted** | `3` accounts (`610aa9f6-168d-4d5d-9042-84d0cfbdf66d`, `d3b9cd88-43e7-46c2-878d-ddde20d43151`, `115ba100-ce25-4a81-8d4b-b084e4285d43`), along with their `3` profiles, `4` campus memberships, and `3` `user_preferences` rows |
| Operational Tables | **Cleared** | `issues` (`3`), `issue_confirmations` (`4`), `work_orders` (`1`), `notifications` (`33`); `0` rows in `resolution_feedback`, `repair_evidence`, `issue_attachments`, `issue_comments`, `preventive_service_logs`, `preventive_schedules`, `announcements`, `role_access_requests` |
| Orphaned Storage Objects | **Deleted** | `20` objects (`9` in `issue-attachments`, `11` in `repair-evidence`, `0` in `profile-avatars`) |
| Owner Administrator | **Preserved** | `1` account (`Khushal Soni`, UUID `d5ffffb2-475c-4fc2-a2d7-b0f2ff6ba4e3`), `1` profile, `2` `ADMINISTRATOR` memberships (Northbridge + MSRIT), `1` `user_preferences`, `1` `platform_owner_config` |
| Campus Infrastructure | **Preserved** | `campuses` (`2`), `buildings` (`21`), `departments` (`20`), `issue_categories` (`26`), `assets` (`6`), `room_allocations` (`4`) |
| Audit History | **Preserved + Logged** | `119` existing `audit_logs` rows preserved + `1` new `CONTROLLED_DATABASE_RESET` event (`120` total) |

## 3. Post-Reset Verification Counts (Observed)

- `authUsersCount`: `1` (`ownerPreserved: true`)
- `profiles`: `1`, `campus_memberships`: `2` (both `ADMINISTRATOR`), `platform_owner_config`: `1`
- `issues`: `0`, `work_orders`: `0`, `notifications`: `0`, `role_access_requests`: `0`
- `storageAfter`: `issue-attachments: 0`, `repair-evidence: 0`, `profile-avatars: 0`
