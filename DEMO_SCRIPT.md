# CampusFix — 2–3 Minute Portfolio Demo Script

**Target Duration:** ~2 minutes 30 seconds  
**Live URL:** https://campus-fix-pied.vercel.app

---

### [0:00–0:25] Problem & Vision
- **Open:** Landing page (`https://campus-fix-pied.vercel.app`).
- **Say:** "On large campuses like MSRIT, maintenance issues—broken classroom projectors, tripped electrical panels, lab AC faults—are usually reported through scattered emails or WhatsApp messages. Tickets get duplicated, internal notes leak, and there's no centralized verification. **CampusFix** is an independent academic prototype built with Next.js 16, TypeScript, PostgreSQL, and Supabase that unifies reporting, technician dispatch, and GIS campus intelligence."

### [0:25–0:55] Four-Role Architecture & Pending Approval
- **Show:** `/login` — click through **Student**, **Administrator**, **Technician**, and **Faculty** tabs.
- **Say:** "CampusFix separates four workspaces with strict database-level authorization. Students self-register and enter their Student workspace after email verification. Technicians and Faculty have dedicated registration forms—capturing Employee ID, department, and maintenance specialization—and are held on an *Awaiting Administrator Approval* guard (`/auth/pending-approval`) until the sole platform Administrator approves them. Administrator signup is disabled everywhere and locked to a single owner in PostgreSQL."

### [0:55–1:30] Student Reporting & MSRIT GIS Explorer
- **Show:** Student dashboard -> **Campus Map** (`/map` on MSRIT) -> **Report Issue** (`/issues/new`).
- **Say:** "Here's our flagship interactive MSRIT Campus Map with 5 layers—Directory, Maintenance Activity, Facilities, Equipment, and Hotspots—using verified OpenStreetMap building polygons without fabricating unknown coordinates. A Student can click any building or scan a room QR tag to launch the 3-step guided report, with automatic duplicate detection and explainable priority scoring."

### [1:30–2:15] Centralized Maintenance Lifecycle & Rejection Loop
- **Show:** Switch to **Administrator** -> **Issue Detail** (`/issues/[id]`) -> Assign **Technician** -> Switch to **Technician Work Orders** (`/work-orders`) -> Accept, Start, Upload Evidence, Submit for Admin Verification -> Back to **Administrator** -> **Approve Repair & Close**.
- **Say:** "Notice the centralized control loop: the Administrator assigns an eligible Technician using internal dispatch notes. Those internal notes and rejected repair attempts are stripped at both the API and PostgreSQL RLS layers—the Student only sees a clean *Maintenance Progress* summary. Once the Technician submits completion evidence, only the Administrator can approve and close the complaint or reject it back to `REOPENED` for rework, triggering the final resolution notification to the reporter."

### [2:15–2:30] Closing & Engineering Rigor
- **Show:** Administrator Dashboard / Analytics (`https://campus-fix-pied.vercel.app`).
- **Say:** "Under the hood, CampusFix runs 13 PostgreSQL migrations with RLS and `SECURITY DEFINER` RPCs, cross-tab session synchronization, instant local theme switching, and 54 automated Vitest and Playwright checks verified live on Vercel."
