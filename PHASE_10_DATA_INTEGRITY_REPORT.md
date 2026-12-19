# CampusFix — Phase 10 Data Integrity & Test Isolation Report

**Audit Date:** 2026-12-19 (`Asia/Kolkata`)  
**Supabase Project:** `CampusFix` (`nbluaeeyhpdcskyiuwps`)  
**Status:** Read-only audit complete; **awaiting user approval before any deletion**.

---

## 1. Exact Inventory of the 9 Abandoned `@campusfix.test` Accounts

| # | User ID | Email | Name | Memberships & Roles | Linked Issues / Work Orders / Storage / Audit | Cleanup Action (Proposed) |
|---|---|---|---|---|---|---|
| 1 | `fb2db312-9abf-492f-a603-f6e0f678d9f3` | `p8-stub-1797620707826-247@campusfix.test` | Student B Tester | `northbridge-polytechnic`: `STUDENT` (active) | 0 issues, 0 WOs, 0 attachments, 0 audit logs | **Delete** auth user (cascades profile/membership) |
| 2 | `898086cf-535e-407e-8528-28cc203259e4` | `p8-tech-1797620707826-213@campusfix.test` | Tech Tester | `northbridge-polytechnic`: `TECHNICIAN` (active) | 0 issues, 0 WOs, 1 notification, 0 audit logs | **Delete** auth user |
| 3 | `1f86712d-b967-4ab1-a725-7bdf3ce7b399` | `p9-verify-1797620432888@campusfix.test` | Phase9 MSRIT Admin | `northbridge-polytechnic`: `ADMINISTRATOR`, `msrit-bengaluru`: `ADMINISTRATOR` | 0 issues, 0 WOs, 0 attachments, 0 audit logs | **Delete** auth user (removes MSRIT test admin) |
| 4 | `b83681c1-3dd5-4865-8c34-ad1087a133a2` | `p9-verify-1797619829794@campusfix.test` | Phase9 MSRIT Admin | `northbridge-polytechnic`: `ADMINISTRATOR`, `msrit-bengaluru`: `ADMINISTRATOR` | 0 issues, 0 WOs, 0 attachments, 0 audit logs | **Delete** auth user (removes MSRIT test admin) |
| 5 | `4789332c-3770-4fda-bfa1-aadf25373f3c` | `p8-adm-1797500613182-904@campusfix.test` | Admin Tester | `northbridge-polytechnic`: `ADMINISTRATOR`, `msrit-bengaluru`: `ADMINISTRATOR` | 0 issues, WO `c808c1b7` (assigner on `CF-2026-1003`), 1 `audit_logs` (`ON DELETE SET NULL`) | **Delete** auth user *after* deleting `CF-2026-1003` |
| 6 | `47196c8e-fc53-4b45-8bf8-0444c92e2031` | `p8-stua-1797500613178-559@campusfix.test` | Student A Verified | `northbridge-polytechnic`: `STUDENT` (active) | Reporter of `CF-2026-1003`, 1 attachment (`47196c8e.../f26f7bb9.../1797500629457-test-attachment.png`), 1 confirmation, 3 notifications, 1 `audit_logs` | **Delete** storage object + `CF-2026-1003` + auth user |
| 7 | `ecc3370f-8e1e-4730-9397-14a46d1baba1` | `p8-stub-1797500613180-359@campusfix.test` | Student B Tester | `northbridge-polytechnic`: `STUDENT` (active) | 0 issues, 0 WOs, 1 confirmation (on `CF-2026-1003`) | **Delete** auth user *after* deleting `CF-2026-1003` |
| 8 | `115ba100-ce25-4a81-8d4b-b084e4285d43` | `p8-tech-1797500613181-998@campusfix.test` | Tech Tester | `northbridge-polytechnic`: `TECHNICIAN` (active) | WO `c808c1b7` (`CF-2026-1003`) **AND** WO `a858e5f7` (`CF-2026-1008`, reported by `Khushal Soni`); 2 notifications, 1 `audit_logs` | **Deactivate membership (`is_active = false`)** to preserve `CF-2026-1008` WO (`ON DELETE RESTRICT`) |
| 9 | `4f2c44fc-0798-4cdb-ac43-2b22e7bae642` | `verify-1797495887256@campusfix.test` | Updated Student Name | `northbridge-polytechnic`: `STUDENT` (active) | Reporter of `CF-2026-1001` | **Delete** `CF-2026-1001` + auth user |

---

## 2. Disposable Northbridge Fixtures vs Preserved Records

### Proposed Disposable Fixtures (Confirmed Automated Test Runs)
- **`CF-2026-1001`** (`b8f39875-a3c6-4b44-9f53-66485955b390`, Northbridge, `SUBMITTED`) — created by `verify-1797495887256@campusfix.test`.
- **`CF-2026-1003`** (`f26f7bb9-cfca-42f8-8410-de3c8430246b`, Northbridge, `IN_PROGRESS`) — created by `p8-stua-1797500613178-559@campusfix.test` (1 storage attachment, 1 work order `c808c1b7`, 2 confirmations, 4 notifications).

### Explicitly Preserved Records (Untouched)
- **Genuine Admin Account:** `d5ffffb2-475c-4fc2-a2d7-b0f2ff6ba4e3` (`Khushal Soni`)
- **`CF-2026-1012`** (`7c31cee3-0601-4f5c-bd8f-161e4939a5d2`, `msrit-bengaluru`, `SUBMITTED`)
- **`CF-2026-1008`** (`0bf7b67b-2b24-41fb-9533-8c3160b066e8`, `northbridge-polytechnic`, `ASSIGNED`)
- **All verified MSRIT infrastructure:** 15 buildings, 18 rooms/facilities, 14 departments, 4 allocations, 15 categories
- **All `audit_logs` rows:** Immutable (`actor_id` uses `ON DELETE SET NULL`, so audit entries remain intact)
