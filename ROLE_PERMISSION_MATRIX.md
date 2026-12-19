# CampusFix — Role & Permission Matrix (Phase 18)

CampusFix enforces a strict **Single-Administrator Centralized Maintenance Lifecycle** across UI, Next.js API routes, PostgreSQL Row-Level Security (RLS), and `SECURITY DEFINER` RPCs (`supabase/migrations/0012_single_admin_and_centralized_lifecycle.sql`).

## 1. Account Provisioning & Limits

| Role | Account Limit | Registration Path | Approval Required |
|---|---|---|---|
| `ADMINISTRATOR` | **Exactly 1 platform owner** | Public registration & access requests disabled (`Owner Sign In` only) | N/A (bound in `public.platform_owner_config` via DB trigger) |
| `STUDENT` | Unlimited | Direct signup (defaults to MSRIT) with email verification | No |
| `FACULTY` | Unlimited | Authenticated access request (`TECHNICIAN` / `FACULTY` only) | Yes — sole `ADMINISTRATOR` |
| `TECHNICIAN` | Unlimited | Authenticated access request (`TECHNICIAN` / `FACULTY` only) | Yes — sole `ADMINISTRATOR` |

## 2. Operational Capability Matrix

| Capability / Action | `STUDENT` | `FACULTY` | `TECHNICIAN` | `ADMINISTRATOR` |
|---|---|---|---|---|
| Report issue (`POST /api/issues`) | Own campus | Own campus | Own campus | Own campus |
| View own reported issues & status timeline | Yes | Yes | Yes | Yes |
| View all campus issues & reporter details | Privacy-safe aggregates / public view only | Privacy-safe aggregates / public view only | Assigned issues & campus maintenance scope | Full campus scope |
| Edit official priority / triage (`PATCH /api/issues/[id]/priority`) | No (`403`) | No (`403`) | No (`403`) | Yes |
| Assign / reassign technician (`POST /api/issues/[id]/assign`) | No (`403`) | No (`403`) | No (`403`) | Yes |
| Accept / Decline / Start / Complete assigned work order (`PATCH /api/work-orders/[id]`) | No (`403`) | No (`403`) | Assigned work orders only (`403`/`404` on others) | Yes |
| Upload repair completion evidence (`POST /api/work-orders/[id]/evidence`) | No (`403`) | No (`403`) | Assigned work orders only | Yes |
| Approve repair & close (`POST /api/issues/[id]/transition` -> `CLOSED`) | No (`403`) | No (`403`) | No (`403`) | **Yes (sole authority)** |
| Reject repair & return to technician (`POST /api/issues/[id]/transition` -> `REOPENED`) | No (`403`) | No (`403`) | No (`403`) | **Yes (sole authority)** |
| Archive / restore closed or resolved report (`POST /api/issues/[id]/archive`) | No (`403`) | No (`403`) | No (`403`) | **Yes (sole authority)** |
| Approve / reject `FACULTY` & `TECHNICIAN` access requests | No (`403`) | No (`403`) | No (`403`) | **Yes (sole authority)** |
| Manage staff, buildings, rooms, assets, QR, allocations, PM, announcements | No (`403`) | No (`403`) | No (`403`) | **Yes (sole authority)** |
| Switch between authorized campuses (`POST /api/campus/switch`) | Authorized campuses | Authorized campuses | Authorized campuses | All active campuses |
