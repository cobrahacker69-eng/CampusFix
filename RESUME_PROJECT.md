# CampusFix — Resume Project Summary

## Links
- **Live Demo:** https://campus-fix-pied.vercel.app
- **GitHub Repository:** https://github.com/cobrahacker69-eng/CampusFix

## Concise Project Description
**CampusFix** is a full-stack Smart Campus Management & Maintenance Intelligence Platform (academic prototype modeled for Ramaiah Institute of Technology — MSRIT) built with Next.js 16, React 19, TypeScript, Tailwind CSS, PostgreSQL/Supabase, Leaflet, and Recharts. It enforces a centralized, role-based maintenance lifecycle across Student, Faculty, Technician, and single-Administrator workspaces with PostgreSQL Row-Level Security (RLS), private storage buckets, and GIS campus mapping.

## Technology Stack
- **Frontend:** Next.js 16 (App Router, Turbopack), React 19, TypeScript, Tailwind CSS, Leaflet / OpenStreetMap, Recharts
- **Backend & Database:** PostgreSQL, Supabase (Auth, PostgREST, RLS, Storage, Realtime), Zod, Custom Brevo SMTP
- **Testing & CI/CD:** Vitest (12 files, 46 unit/security tests), Playwright (desktop & mobile E2E), GitHub Actions, Vercel

---

## 3-Bullet ATS-Friendly Resume Version
- Architected **CampusFix**, a multi-campus maintenance intelligence platform using **Next.js 16, TypeScript, PostgreSQL, and Supabase**, enforcing a centralized 8-stage repair lifecycle across 47 App Router routes and 13 database migrations.
- Engineered defense-in-depth **PostgreSQL RLS policies, `SECURITY DEFINER` RPCs, and single-Administrator database triggers**, isolating internal work-order notes, unverified repair evidence, and cross-campus data across direct REST and API endpoints.
- Built an interactive **Leaflet/OpenStreetMap campus GIS explorer** with 5 toggleable layers, verified GeoJSON building polygons, cross-tab session synchronization (`BroadcastChannel`), and **54 automated tests** (46 Vitest + 8 Playwright).

## 4-Bullet Technical Resume Version
- **Full-Stack Architecture & Centralized Workflow:** Designed and shipped **CampusFix** (`Next.js 16`, `React 19`, `TypeScript`, `PostgreSQL/Supabase`), connecting Student/Faculty reporting, Technician work-order execution, and sole-Administrator verification/closure (`SUBMITTED → ASSIGNED → IN_PROGRESS → RESOLVED_AWAITING_VERIFICATION → CLOSED → ARCHIVED`) with rejection/rework loops.
- **Database Security & RLS Hardening:** Authored 13 additive PostgreSQL migrations featuring `platform_owner_config` single-admin triggers, atomic `SECURITY DEFINER` lifecycle RPCs (`SET search_path = ''`), and strict RLS on `work_orders`, `repair_evidence`, and `issue_status_history` paired with `get_sanitized_issue_history()` for reporter-safe timelines.
- **Authentication & Cross-Tab Session Sync:** Resolved Next.js App Router persistent-layout identity desync by keying shell trees by `(userId, campusId, role)`, adding `BroadcastChannel` + `localStorage` cross-tab synchronization, `/api/auth/session-check`, `private, no-store` headers, and dedicated Technician/Faculty approval-gated registration (`/auth/pending-approval`).
- **GIS Mapping, Testing & Deployment:** Integrated a 5-layer Leaflet campus map (15 MSRIT buildings, 4 OSM-verified polygons, 18 rooms, 10 documented capacities) and verified production releases with **46 Vitest tests**, **8 Playwright E2E tests**, live RLS penetration checks, and Vercel deployment.

## Verified Technical Achievements
- **47** compiled Next.js 16 App Router routes (static, partial-prerendered, and dynamic API endpoints).
- **13** additive PostgreSQL migrations (`0001`–`0013`) with zero `DROP SCHEMA` or `RLS` bypasses.
- **100%** pass rate across ESLint, `next typegen && tsc --noEmit`, 46 Vitest unit/security tests, and 8 Playwright desktop/mobile E2E tests.
- **Live Production Verification:** Verified on `https://campus-fix-pied.vercel.app` across simultaneous multi-role browser contexts and direct Supabase PostgREST security checks.
