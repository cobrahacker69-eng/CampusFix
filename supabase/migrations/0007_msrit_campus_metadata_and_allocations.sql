-- 0007_msrit_campus_metadata_and_allocations.sql
-- Adds geographic coordinates, provenance, capacity, room allocations,
-- unregistered room verification fields, and multi-campus active-campus preference support.

ALTER TABLE public.campuses
  ADD COLUMN IF NOT EXISTS latitude NUMERIC(9, 6),
  ADD COLUMN IF NOT EXISTS longitude NUMERIC(9, 6),
  ADD COLUMN IF NOT EXISTS boundary_geojson JSONB,
  ADD COLUMN IF NOT EXISTS is_prototype BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS prototype_notice TEXT;

ALTER TABLE public.buildings
  ADD COLUMN IF NOT EXISTS latitude NUMERIC(9, 6),
  ADD COLUMN IF NOT EXISTS longitude NUMERIC(9, 6),
  ADD COLUMN IF NOT EXISTS osm_way_id BIGINT,
  ADD COLUMN IF NOT EXISTS source_url TEXT,
  ADD COLUMN IF NOT EXISTS verification_status TEXT NOT NULL DEFAULT 'ADMIN_VERIFIED'
    CHECK (verification_status IN ('VERIFIED_OFFICIAL', 'HISTORICAL_PUBLISHED', 'PUBLIC_MAP_DATA', 'ADMIN_VERIFIED', 'PENDING_VERIFICATION')),
  ADD COLUMN IF NOT EXISTS verified_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS notes TEXT;

ALTER TABLE public.locations
  ADD COLUMN IF NOT EXISTS capacity INTEGER CHECK (capacity IS NULL OR capacity > 0),
  ADD COLUMN IF NOT EXISTS source_url TEXT,
  ADD COLUMN IF NOT EXISTS source_date DATE,
  ADD COLUMN IF NOT EXISTS verification_status TEXT NOT NULL DEFAULT 'ADMIN_VERIFIED'
    CHECK (verification_status IN ('VERIFIED_OFFICIAL', 'HISTORICAL_PUBLISHED', 'PUBLIC_MAP_DATA', 'ADMIN_VERIFIED', 'PENDING_VERIFICATION')),
  ADD COLUMN IF NOT EXISTS verified_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS notes TEXT;

ALTER TABLE public.issues
  ADD COLUMN IF NOT EXISTS unregistered_room_code TEXT,
  ADD COLUMN IF NOT EXISTS room_verification_status TEXT NOT NULL DEFAULT 'NOT_APPLICABLE'
    CHECK (room_verification_status IN ('NOT_APPLICABLE', 'PENDING_ADMIN_VERIFICATION', 'VERIFIED', 'REJECTED'));

ALTER TABLE public.user_preferences
  ADD COLUMN IF NOT EXISTS active_campus_id UUID REFERENCES public.campuses(id) ON DELETE SET NULL;

-- Separate term-specific room allocations (never treated as real-time occupancy)
CREATE TABLE IF NOT EXISTS public.room_allocations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  campus_id UUID NOT NULL REFERENCES public.campuses(id) ON DELETE CASCADE,
  location_id UUID NOT NULL REFERENCES public.locations(id) ON DELETE CASCADE,
  department_id UUID REFERENCES public.departments(id) ON DELETE SET NULL,
  academic_term TEXT NOT NULL,
  section_label TEXT NOT NULL,
  source_url TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (location_id, academic_term, section_label)
);

CREATE INDEX IF NOT EXISTS idx_room_allocations_campus_loc ON public.room_allocations(campus_id, location_id);
CREATE INDEX IF NOT EXISTS idx_buildings_campus_active ON public.buildings(campus_id, is_active);
CREATE INDEX IF NOT EXISTS idx_issues_campus_unregistered_room ON public.issues(campus_id, room_verification_status)
  WHERE room_verification_status = 'PENDING_ADMIN_VERIFICATION';

DROP TRIGGER IF EXISTS trg_room_allocations_updated_at ON public.room_allocations;
CREATE TRIGGER trg_room_allocations_updated_at
BEFORE UPDATE ON public.room_allocations
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.room_allocations ENABLE ROW LEVEL SECURITY;

CREATE POLICY room_allocations_select ON public.room_allocations FOR SELECT TO authenticated
  USING (app.is_campus_member(campus_id));
CREATE POLICY room_allocations_insert ON public.room_allocations FOR INSERT TO authenticated
  WITH CHECK (app.is_campus_admin(campus_id));
CREATE POLICY room_allocations_update ON public.room_allocations FOR UPDATE TO authenticated
  USING (app.is_campus_admin(campus_id)) WITH CHECK (app.is_campus_admin(campus_id));
CREATE POLICY room_allocations_delete ON public.room_allocations FOR DELETE TO authenticated
  USING (app.is_campus_admin(campus_id));
