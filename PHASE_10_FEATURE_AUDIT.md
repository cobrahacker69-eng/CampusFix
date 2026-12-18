# CampusFix — Phase 10 Feature Audit Matrix

**Updated:** Phase 10.1 Baseline (`2026-12-19`)

| # | Module / Feature | Initial Audit Status | Root Cause / Finding | Target Phase |
|---|---|---|---|---|
| 1 | **Dashboard** | PARTIALLY WORKING | Correct MSRIT workspace; empty actionable queue whitespace, needs clearer role-specific next actions & operational summaries | Phase 10.2 |
| 2 | **Campus Map** | PARTIALLY WORKING | Leaflet renders 4/15 mapped buildings; needs campus controls, legend, building labels, open-issue overlays, clearer unmapped directory | Phase 10.3 |
| 3 | **Buildings, Assets & QR** | BROKEN (QR / UX) | 3 stacked forms; empty MSRIT assets; QR code generation/preview/download/LAN URL needs full repair & decode verification | Phase 10.3 |
| 4 | **Report Issue** | PARTIALLY WORKING | Too technical/lengthy; preselects arbitrary first category; guesses floor; always shows unlisted room field | Phase 10.4 |
| 5 | **Campus Issues** | PARTIALLY WORKING | `CF-2026-1012` visible; needs better filters, sorting, pagination, card/table toggle, confirmation distinction | Phase 10.4 |
| 6 | **Issue Details** | PARTIALLY WORKING | Raw UUID in breadcrumb; needs human-readable ref, visual lifecycle timeline, clear admin closure & technician assignment | Phase 10.4 |
| 7 | **Technician Assignment** | BROKEN | Included `ADMINISTRATOR` role in dropdown & RPC check; missing workload/specialization/availability info | Phase 10.1 / 10.4 |
| 8 | **Staff & Roles** | PARTIALLY WORKING | 9 leaked `@campusfix.test` accounts visible; needs role sections, search/filters, technician details, profile completeness | Phase 10.1 / 10.4 |
| 9 | **Triage & Dispatch** | PARTIALLY WORKING | Raw JSON audit metadata & action codes; needs readable operational feed & expandable technical metadata | Phase 10.4 |
| 10 | **Work Orders** | BROKEN (Admin) | Administrators see personal technician view (`technician_id = user.id`) instead of campus-wide work orders overview | Phase 10.1 / 10.4 |
| 11 | **Campus Intelligence** | PARTIALLY WORKING | Insufficient-data state works; hotspot cards overlap; empty panels need explainable rules & preventive schedules | Phase 10.5 |
| 12 | **Analytics & Reports** | PARTIALLY WORKING | UTC `.slice(0, 10)` shifts IST dates; dark-mode Recharts tooltip/axes contrast poor; oversized charts | Phase 10.5 |
| 13 | **Notifications** | PARTIALLY WORKING | Missing `campus_id` filter leaks Northbridge notifications into MSRIT; needs date grouping & category filters | Phase 10.1 / 10.6 |
| 14 | **Announcements** | PARTIALLY WORKING | Basic form only; needs draft/publish/schedule/expiry/archive, audience targeting, and notice history | Phase 10.6 |
| 15 | **Settings & Profile** | PARTIALLY WORKING | Global `NPU-2026-0111` shown in MSRIT; needs clear campus vs account stats, security/password polish | Phase 10.6 |
| 16 | **Theme Switching** | VERIFIED WORKING | `useCampusTheme` measured at `5.5ms` in-page DOM flip; persists across reload; preserve & audit dark/light tokens | Phase 10.2 / 10.7 |
