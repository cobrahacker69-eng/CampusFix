-- 0002_core_tables.sql
-- Normalized PostgreSQL schema for CampusFix with campus isolation, constraints, and indexes.

-- 1. Campuses
CREATE TABLE IF NOT EXISTS public.campuses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  timezone TEXT NOT NULL DEFAULT 'UTC',
  emergency_phone TEXT NOT NULL DEFAULT 'Campus Security: Ext. 911',
  emergency_note TEXT NOT NULL DEFAULT 'CampusFix is not an emergency dispatch service. For immediate fire, electrical arcing, gas leak, or life-safety hazards, contact Campus Security directly.',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Departments (Academic & Maintenance/Operations)
CREATE TABLE IF NOT EXISTS public.departments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  campus_id UUID NOT NULL REFERENCES public.campuses(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('ACADEMIC', 'MAINTENANCE', 'IT', 'HOSTEL')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (campus_id, code)
);

-- 3. User Profiles (1:1 with auth.users; never stores passwords)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL,
  institution TEXT NOT NULL DEFAULT 'Northbridge Polytechnic University',
  enrollment_or_employee_id TEXT,
  academic_department TEXT,
  academic_year TEXT,
  contact_number TEXT,
  avatar_path TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Campus Memberships & Roles
CREATE TABLE IF NOT EXISTS public.campus_memberships (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  campus_id UUID NOT NULL REFERENCES public.campuses(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'STUDENT' CHECK (role IN ('STUDENT', 'FACULTY', 'TECHNICIAN', 'ADMINISTRATOR')),
  department_id UUID REFERENCES public.departments(id) ON DELETE SET NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  provisioned_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (campus_id, user_id)
);

-- 5. Buildings
CREATE TABLE IF NOT EXISTS public.buildings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  campus_id UUID NOT NULL REFERENCES public.campuses(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  building_type TEXT NOT NULL CHECK (building_type IN ('ACADEMIC', 'LABORATORY', 'HOSTEL', 'ADMIN', 'UTILITY', 'COMMON')),
  floor_count INTEGER NOT NULL DEFAULT 1 CHECK (floor_count >= 1 AND floor_count <= 100),
  map_x NUMERIC(5, 2) NOT NULL DEFAULT 50.00 CHECK (map_x >= 0 AND map_x <= 100),
  map_y NUMERIC(5, 2) NOT NULL DEFAULT 50.00 CHECK (map_y >= 0 AND map_y <= 100),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (campus_id, code)
);

-- 6. Locations (Rooms, Labs, Hostels, Corridors)
CREATE TABLE IF NOT EXISTS public.locations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  campus_id UUID NOT NULL REFERENCES public.campuses(id) ON DELETE CASCADE,
  building_id UUID NOT NULL REFERENCES public.buildings(id) ON DELETE CASCADE,
  floor_label TEXT NOT NULL,
  room_code TEXT NOT NULL,
  name TEXT NOT NULL,
  location_type TEXT NOT NULL DEFAULT 'ROOM',
  is_private_residential BOOLEAN NOT NULL DEFAULT FALSE,
  criticality TEXT NOT NULL DEFAULT 'MEDIUM' CHECK (criticality IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')),
  qr_token UUID NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (building_id, room_code)
);

-- 7. Issue Categories
CREATE TABLE IF NOT EXISTS public.issue_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  campus_id UUID NOT NULL REFERENCES public.campuses(id) ON DELETE CASCADE,
  slug TEXT NOT NULL,
  name TEXT NOT NULL,
  subcategory TEXT NOT NULL DEFAULT 'General',
  default_sla_hours INTEGER NOT NULL DEFAULT 48 CHECK (default_sla_hours > 0),
  base_safety_risk INTEGER NOT NULL DEFAULT 1 CHECK (base_safety_risk BETWEEN 1 AND 5),
  is_safety_sensitive BOOLEAN NOT NULL DEFAULT FALSE,
  safety_guidance TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (campus_id, slug, subcategory)
);

-- 8. Assets (Trackable Campus Equipment)
CREATE TABLE IF NOT EXISTS public.assets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  campus_id UUID NOT NULL REFERENCES public.campuses(id) ON DELETE CASCADE,
  location_id UUID NOT NULL REFERENCES public.locations(id) ON DELETE CASCADE,
  category_id UUID REFERENCES public.issue_categories(id) ON DELETE SET NULL,
  asset_tag TEXT NOT NULL,
  name TEXT NOT NULL,
  model_info TEXT,
  serial_number TEXT,
  criticality TEXT NOT NULL DEFAULT 'MEDIUM' CHECK (criticality IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')),
  status TEXT NOT NULL DEFAULT 'OPERATIONAL' CHECK (status IN ('OPERATIONAL', 'NEEDS_REPAIR', 'UNDER_MAINTENANCE', 'DECOMMISSIONED')),
  qr_token UUID NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  installed_at DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (campus_id, asset_tag)
);

-- 9. Issues (Maintenance Tickets)
CREATE TABLE IF NOT EXISTS public.issues (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reference_code TEXT NOT NULL UNIQUE,
  campus_id UUID NOT NULL REFERENCES public.campuses(id) ON DELETE CASCADE,
  reporter_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  category_id UUID NOT NULL REFERENCES public.issue_categories(id) ON DELETE RESTRICT,
  building_id UUID NOT NULL REFERENCES public.buildings(id) ON DELETE RESTRICT,
  location_id UUID REFERENCES public.locations(id) ON DELETE SET NULL,
  asset_id UUID REFERENCES public.assets(id) ON DELETE SET NULL,
  floor_label TEXT NOT NULL DEFAULT 'Ground',
  custom_location_note TEXT,
  title TEXT NOT NULL CHECK (char_length(title) >= 5 AND char_length(title) <= 180),
  description TEXT NOT NULL CHECK (char_length(description) >= 10),
  normalized_text TEXT NOT NULL DEFAULT '',
  user_urgency TEXT NOT NULL DEFAULT 'MEDIUM' CHECK (user_urgency IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')),
  recommended_priority TEXT NOT NULL DEFAULT 'MEDIUM' CHECK (recommended_priority IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')),
  priority TEXT NOT NULL DEFAULT 'MEDIUM' CHECK (priority IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')),
  priority_reasons JSONB NOT NULL DEFAULT '[]'::jsonb,
  priority_overridden_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  priority_override_reason TEXT,
  safety_flagged BOOLEAN NOT NULL DEFAULT FALSE,
  safety_guidance TEXT,
  status TEXT NOT NULL DEFAULT 'SUBMITTED' CHECK (
    status IN (
      'SUBMITTED',
      'UNDER_REVIEW',
      'ASSIGNED',
      'IN_PROGRESS',
      'RESOLVED_AWAITING_VERIFICATION',
      'CLOSED',
      'REOPENED',
      'REJECTED',
      'DUPLICATE'
    )
  ),
  is_privacy_restricted BOOLEAN NOT NULL DEFAULT FALSE,
  confirmation_count INTEGER NOT NULL DEFAULT 1 CHECK (confirmation_count >= 1),
  duplicate_of_issue_id UUID REFERENCES public.issues(id) ON DELETE SET NULL,
  sla_due_at TIMESTAMPTZ,
  resolved_at TIMESTAMPTZ,
  closed_at TIMESTAMPTZ,
  closure_type TEXT CHECK (closure_type IS NULL OR closure_type IN ('VERIFIED_BY_REPORTER', 'ADMIN_CLOSED')),
  closure_explanation TEXT,
  idempotency_key TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (reporter_id, idempotency_key)
);

-- 10. Issue Attachments (Private Storage Metadata)
CREATE TABLE IF NOT EXISTS public.issue_attachments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  campus_id UUID NOT NULL REFERENCES public.campuses(id) ON DELETE CASCADE,
  issue_id UUID NOT NULL REFERENCES public.issues(id) ON DELETE CASCADE,
  uploaded_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  storage_path TEXT NOT NULL UNIQUE,
  file_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 5242880),
  sha256 TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 11. Issue Confirmations (1 per user per issue)
CREATE TABLE IF NOT EXISTS public.issue_confirmations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  campus_id UUID NOT NULL REFERENCES public.campuses(id) ON DELETE CASCADE,
  issue_id UUID NOT NULL REFERENCES public.issues(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (issue_id, user_id)
);

-- 12. Issue Comments
CREATE TABLE IF NOT EXISTS public.issue_comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  campus_id UUID NOT NULL REFERENCES public.campuses(id) ON DELETE CASCADE,
  issue_id UUID NOT NULL REFERENCES public.issues(id) ON DELETE CASCADE,
  author_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  body TEXT NOT NULL CHECK (char_length(body) >= 1 AND char_length(body) <= 3000),
  is_internal BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 13. Work Orders
CREATE TABLE IF NOT EXISTS public.work_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  campus_id UUID NOT NULL REFERENCES public.campuses(id) ON DELETE CASCADE,
  issue_id UUID NOT NULL REFERENCES public.issues(id) ON DELETE CASCADE,
  technician_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  assigned_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  department_id UUID REFERENCES public.departments(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'PENDING_ACCEPTANCE' CHECK (
    status IN ('PENDING_ACCEPTANCE', 'ACCEPTED', 'IN_PROGRESS', 'COMPLETED', 'REASSIGNED', 'DECLINED')
  ),
  repair_notes TEXT,
  accepted_at TIMESTAMPTZ,
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 14. Issue Status History (Immutable lifecycle log)
CREATE TABLE IF NOT EXISTS public.issue_status_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  campus_id UUID NOT NULL REFERENCES public.campuses(id) ON DELETE CASCADE,
  issue_id UUID NOT NULL REFERENCES public.issues(id) ON DELETE CASCADE,
  previous_status TEXT,
  new_status TEXT NOT NULL,
  actor_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  reason TEXT,
  closure_type TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 15. Repair Evidence (Private Storage Metadata)
CREATE TABLE IF NOT EXISTS public.repair_evidence (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  campus_id UUID NOT NULL REFERENCES public.campuses(id) ON DELETE CASCADE,
  work_order_id UUID NOT NULL REFERENCES public.work_orders(id) ON DELETE CASCADE,
  issue_id UUID NOT NULL REFERENCES public.issues(id) ON DELETE CASCADE,
  uploaded_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  storage_path TEXT NOT NULL UNIQUE,
  file_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 5242880),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 16. Resolution Feedback (Reporter Verification / Reopen Record)
CREATE TABLE IF NOT EXISTS public.resolution_feedback (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  campus_id UUID NOT NULL REFERENCES public.campuses(id) ON DELETE CASCADE,
  issue_id UUID NOT NULL REFERENCES public.issues(id) ON DELETE CASCADE,
  reporter_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  outcome TEXT NOT NULL CHECK (outcome IN ('VERIFIED', 'REOPENED')),
  rating INTEGER CHECK (rating IS NULL OR (rating BETWEEN 1 AND 5)),
  comment TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 17. Notifications
CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  campus_id UUID NOT NULL REFERENCES public.campuses(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  link_url TEXT,
  related_issue_id UUID REFERENCES public.issues(id) ON DELETE SET NULL,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 18. User Preferences
CREATE TABLE IF NOT EXISTS public.user_preferences (
  user_id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  theme TEXT NOT NULL DEFAULT 'dark' CHECK (theme IN ('light', 'dark', 'system')),
  notify_status_changes BOOLEAN NOT NULL DEFAULT TRUE,
  notify_comments BOOLEAN NOT NULL DEFAULT TRUE,
  notify_assignments BOOLEAN NOT NULL DEFAULT TRUE,
  notify_announcements BOOLEAN NOT NULL DEFAULT TRUE,
  notify_overdue BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 19. Announcements
CREATE TABLE IF NOT EXISTS public.announcements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  campus_id UUID NOT NULL REFERENCES public.campuses(id) ON DELETE CASCADE,
  author_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  severity TEXT NOT NULL DEFAULT 'INFO' CHECK (severity IN ('INFO', 'ADVISORY', 'URGENT')),
  is_published BOOLEAN NOT NULL DEFAULT FALSE,
  published_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 20. Maintenance Rules & Intelligence Config per Campus
CREATE TABLE IF NOT EXISTS public.maintenance_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  campus_id UUID NOT NULL UNIQUE REFERENCES public.campuses(id) ON DELETE CASCADE,
  duplicate_window_days INTEGER NOT NULL DEFAULT 30 CHECK (duplicate_window_days BETWEEN 1 AND 180),
  recurrence_window_days INTEGER NOT NULL DEFAULT 90 CHECK (recurrence_window_days BETWEEN 7 AND 365),
  recurrence_threshold INTEGER NOT NULL DEFAULT 3 CHECK (recurrence_threshold BETWEEN 2 AND 20),
  health_weight_unresolved NUMERIC(4, 2) NOT NULL DEFAULT 0.35,
  health_weight_sla NUMERIC(4, 2) NOT NULL DEFAULT 0.25,
  health_weight_verified NUMERIC(4, 2) NOT NULL DEFAULT 0.25,
  health_weight_recurrence NUMERIC(4, 2) NOT NULL DEFAULT 0.15,
  min_issues_for_score INTEGER NOT NULL DEFAULT 5 CHECK (min_issues_for_score >= 1),
  updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 21. Audit Logs (Immutable security & administrative trail)
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  campus_id UUID REFERENCES public.campuses(id) ON DELETE SET NULL,
  actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  target_table TEXT NOT NULL,
  target_id UUID,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_memberships_user ON public.campus_memberships(user_id, is_active);
CREATE INDEX IF NOT EXISTS idx_memberships_campus_role ON public.campus_memberships(campus_id, role, is_active);
CREATE INDEX IF NOT EXISTS idx_locations_building ON public.locations(building_id);
CREATE INDEX IF NOT EXISTS idx_assets_location ON public.assets(location_id);
CREATE INDEX IF NOT EXISTS idx_issues_campus_status ON public.issues(campus_id, status);
CREATE INDEX IF NOT EXISTS idx_issues_campus_created ON public.issues(campus_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_issues_reporter ON public.issues(reporter_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_issues_asset ON public.issues(asset_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_issues_location ON public.issues(location_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_issues_normalized_trgm ON public.issues USING GIN (normalized_text gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_work_orders_tech_status ON public.work_orders(technician_id, status);
CREATE INDEX IF NOT EXISTS idx_work_orders_issue ON public.work_orders(issue_id);
CREATE INDEX IF NOT EXISTS idx_notifications_user_unread ON public.notifications(user_id, is_read, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_campus_created ON public.audit_logs(campus_id, created_at DESC);

-- Attach updated_at triggers
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'campuses',
    'departments',
    'profiles',
    'campus_memberships',
    'buildings',
    'locations',
    'assets',
    'issues',
    'issue_comments',
    'work_orders',
    'user_preferences',
    'announcements',
    'maintenance_rules'
  ]
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%I_updated_at ON public.%I;', tbl, tbl);
    EXECUTE format('CREATE TRIGGER trg_%I_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();', tbl, tbl);
  END LOOP;
END $$;
