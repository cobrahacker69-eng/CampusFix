# CampusFix — Phase 10 Data Integrity & Test Isolation Report

**Audit Date:** 2026-12-19 (`Asia/Kolkata`)  
**Supabase Project:** `CampusFix` (`nbluaeeyhpdcskyiuwps`)

---

## 1. Campus Inventory Classification

| Campus | Slug | Classification | Buildings | Mapped | Rooms | Capacities | Depts | Allocations | Categories |
|---|---|---|---:|---:|---:|---:|---:|---:|---:|
| **Ramaiah Institute of Technology (MSRIT Prototype)** | `msrit-bengaluru` | Verified institutional metadata + independent prototype | 15 | 4 | 18 | 10 | 14 | 4 | 15 |
| **Northbridge Polytechnic University (Demo Campus)** | `northbridge-polytechnic` | Fictional demonstration campus (isolated) | 6 | 0 | 6+ | — | 6+ | 0 | 6+ |

- **Assets (`public.assets`):** `0` records (MSRIT inventory intentionally not fabricated; ready for admin registration or CSV import).
- **Announcements (`public.announcements`):** `0` records.

---

## 2. Live Issues & Work Orders Classification

| Ref | Campus | Status | Reporter | Classification | Action |
|---|---|---|---|---|---|
| `CF-2026-1012` | `msrit-bengaluru` | `SUBMITTED` | Khushal Soni | **Genuine user-generated complaint** (`TEST — Projector not working`) | **PRESERVE** |
| `CF-2026-1008` | `northbridge-polytechnic` | `ASSIGNED` | Khushal Soni | Genuine demo-campus test complaint | **PRESERVE** |
| `CF-2026-1003` | `northbridge-polytechnic` | `IN_PROGRESS` | Student A Verified | Phase 8 E2E fixture (linked to `p8-stua` / `p8-tech`) | Review for cleanup |
| `CF-2026-1001` | `northbridge-polytechnic` | `SUBMITTED` | Updated Student Name | Phase 7/8 live verification fixture (`verify-1797495887256`) | Review for cleanup |

---

## 3. Account Ownership & Abandoned Test Fixture Inventory

### A. Genuine Owner Account (PRESERVE)
- **User ID:** `d5ffffb2-475c-4fc2-a2d7-b0f2ff6ba4e3`
- **Name:** `Khushal Soni`
- **Global Profile:** `enrollment_or_employee_id = NPU-2026-0111`, `academic_department = Artificial Intelligence And Data Science`
- **Active Campus:** `msrit-bengaluru`
- **Memberships:** `msrit-bengaluru` (`ADMINISTRATOR`, active), `northbridge-polytechnic` (`ADMINISTRATOR`, active)
- **Note:** `NPU-2026-0111` appears in MSRIT Settings because `profiles.enrollment_or_employee_id` is currently a global user column rather than per-campus. Phase 10.6 will clearly distinguish global profile vs campus membership metadata (and propose an optional additive `campus_memberships` identifier column if desired).

### B. Abandoned Automated Verification Accounts (Approval-Ready Cleanup List)
The following **9 accounts** (`*@campusfix.test`) were left behind by interrupted Phase 8/9 verification runs and are **NOT** genuine campus staff or students. **No destructive deletion has been performed** pending user approval:

1. `fb2db312-9abf-492f-a603-f6e0f678d9f3` — `p8-stub-1797620707826-247@campusfix.test` (`STUDENT`, Northbridge)
2. `898086cf-535e-407e-8528-28cc203259e4` — `p8-tech-1797620707826-213@campusfix.test` (`TECHNICIAN`, Northbridge)
3. `1f86712d-b967-4ab1-a725-7bdf3ce7b399` — `p9-verify-1797620432888@campusfix.test` (`ADMINISTRATOR`, Northbridge + MSRIT) — *caused `Phase9 MSRIT Admin` to appear in MSRIT Staff & Technician dropdown*
4. `b83681c1-3dd5-4865-8c34-ad1087a133a2` — `p9-verify-1797619829794@campusfix.test` (`ADMINISTRATOR`, Northbridge + MSRIT)
5. `4789332c-3770-4fda-bfa1-aadf25373f3c` — `p8-adm-1797500613182-904@campusfix.test` (`ADMINISTRATOR`, Northbridge + MSRIT)
6. `47196c8e-fc53-4b45-8bf8-0444c92e2031` — `p8-stua-1797500613178-559@campusfix.test` (`STUDENT`, Northbridge)
7. `ecc3370f-8e1e-4730-9397-14a46d1baba1` — `p8-stub-1797500613180-359@campusfix.test` (`STUDENT`, Northbridge)
8. `115ba100-ce25-4a81-8d4b-b084e4285d43` — `p8-tech-1797500613181-998@campusfix.test` (`TECHNICIAN`, Northbridge)
9. `4f2c44fc-0798-4cdb-ac43-2b22e7bae642` — `verify-1797495887256@campusfix.test` (`STUDENT`, Northbridge)

---

## 4. Root Causes Identified in Phase 10.1

1. **Administrators appearing in Technician Assignment dropdown:** `src/app/(app)/issues/[id]/page.tsx` queried `.in("role", ["TECHNICIAN", "ADMINISTRATOR"])` instead of `.eq("role", "TECHNICIAN")`.
2. **Work Orders showing personal technician view to Administrators:** `src/app/(app)/work-orders/page.tsx` unconditionally applied `.eq("technician_id", session.user.id)`, hiding all campus work orders from administrators.
3. **Cross-campus Notifications leak in UI:** `src/lib/auth/session.ts` and `src/app/(app)/notifications/page.tsx` queried `notifications` by `user_id` without `.eq("campus_id", activeMembership.campus.id)`, causing Northbridge notifications to appear in MSRIT.
4. **Analytics UTC vs `Asia/Kolkata` date grouping:** `src/components/analytics/analytics-client.tsx` used `i.created_at.slice(0, 10)` (UTC), shifting `2026-12-19 01:20 IST` complaints to `2026-12-18`.
5. **Test accounts polluting Staff & Roles:** Automated test scripts (`verify-phase8-e2e.mjs` / `verify-phase9-live.mjs`) leaked accounts when interrupted before `finally` cleanup.
