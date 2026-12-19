-- 0011_access_requests_and_perf_indexes.sql
-- 1. Hardened role_access_requests table requiring verified profile identity (user_id NOT NULL),
--    preventing duplicate pending requests per (user_id, campus_id, requested_role),
--    blocking direct client mutations, and enforcing atomic review_role_access_request() RPC.
-- 2. Adds verified building footprint_geojson, footprint_source, and footprint_verified_at columns.
-- 3. Adds composite performance indexes for notifications and work_orders.

CREATE TABLE IF NOT EXISTS public.role_access_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  campus_id UUID NOT NULL REFERENCES public.campuses(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  full_name TEXT NOT NULL,
  requested_role TEXT NOT NULL CHECK (requested_role IN ('ADMINISTRATOR', 'TECHNICIAN', 'FACULTY')),
  identifier TEXT NOT NULL,
  department TEXT,
  designation TEXT,
  specialization TEXT,
  justification TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')),
  reviewed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  review_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_role_access_requests_campus_status
  ON public.role_access_requests(campus_id, status, created_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS idx_role_access_requests_unique_pending
  ON public.role_access_requests(user_id, campus_id, requested_role)
  WHERE status = 'PENDING';

DROP TRIGGER IF EXISTS trg_role_access_requests_updated_at ON public.role_access_requests;
CREATE TRIGGER trg_role_access_requests_updated_at
BEFORE UPDATE ON public.role_access_requests
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.role_access_requests ENABLE ROW LEVEL SECURITY;

CREATE POLICY role_access_requests_select ON public.role_access_requests
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR app.is_campus_admin(campus_id));

CREATE POLICY role_access_requests_insert ON public.role_access_requests
  FOR INSERT TO authenticated
  WITH CHECK (FALSE); -- Submitted exclusively via validated server API route

CREATE POLICY role_access_requests_update ON public.role_access_requests
  FOR UPDATE TO authenticated
  USING (FALSE); -- Managed exclusively via atomic review_role_access_request() RPC

CREATE POLICY role_access_requests_delete ON public.role_access_requests
  FOR DELETE TO authenticated
  USING (FALSE);

-- Atomic, concurrency-safe RPC for approving or rejecting privileged role access requests
CREATE OR REPLACE FUNCTION public.review_role_access_request(
  p_request_id UUID,
  p_decision TEXT,
  p_review_notes TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_reviewer UUID := auth.uid();
  v_req RECORD;
  v_existing_mem RECORD;
  v_other_admins INTEGER;
  v_membership_id UUID;
BEGIN
  IF v_reviewer IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF p_decision NOT IN ('APPROVED', 'REJECTED') THEN
    RAISE EXCEPTION 'Invalid review decision: %', p_decision;
  END IF;

  -- Lock request row so concurrent/repeated approvals cannot race
  SELECT *
  INTO v_req
  FROM public.role_access_requests
  WHERE id = p_request_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Access request not found';
  END IF;

  IF NOT app.is_campus_admin(v_req.campus_id) THEN
    RAISE EXCEPTION 'Forbidden: only campus administrators can review requests for this campus';
  END IF;

  IF v_req.user_id = v_reviewer THEN
    RAISE EXCEPTION 'Self-approval or self-review of access requests is prohibited';
  END IF;

  IF v_req.status <> 'PENDING' THEN
    RAISE EXCEPTION 'Access request has already been %', v_req.status;
  END IF;

  UPDATE public.role_access_requests
  SET
    status = p_decision,
    reviewed_by = v_reviewer,
    reviewed_at = NOW(),
    review_notes = NULLIF(TRIM(COALESCE(p_review_notes, '')), '')
  WHERE id = v_req.id;

  IF p_decision = 'APPROVED' THEN
    SELECT id, role, is_active
    INTO v_existing_mem
    FROM public.campus_memberships
    WHERE campus_id = v_req.campus_id AND user_id = v_req.user_id
    FOR UPDATE;

    -- Preserve last-administrator protection if an existing active admin were ever modified
    IF FOUND AND v_existing_mem.role = 'ADMINISTRATOR' AND v_existing_mem.is_active = TRUE
       AND v_req.requested_role <> 'ADMINISTRATOR' THEN
      PERFORM 1 FROM public.campuses c WHERE c.id = v_req.campus_id FOR UPDATE;
      SELECT COUNT(*)
      INTO v_other_admins
      FROM public.campus_memberships cm
      JOIN public.profiles p ON p.id = cm.user_id
      JOIN auth.users u ON u.id = cm.user_id
      WHERE cm.campus_id = v_req.campus_id
        AND cm.role = 'ADMINISTRATOR'
        AND cm.is_active = TRUE
        AND cm.id <> v_existing_mem.id;
      IF v_other_admins = 0 THEN
        RAISE EXCEPTION 'Cannot demote the last active campus administrator';
      END IF;
    END IF;

    INSERT INTO public.campus_memberships (
      campus_id,
      user_id,
      role,
      is_active,
      provisioned_by,
      specialization,
      campus_identifier,
      campus_department
    )
    VALUES (
      v_req.campus_id,
      v_req.user_id,
      v_req.requested_role,
      TRUE,
      v_reviewer,
      NULLIF(TRIM(COALESCE(v_req.specialization, '')), ''),
      v_req.identifier,
      NULLIF(TRIM(COALESCE(v_req.department, '')), '')
    )
    ON CONFLICT (campus_id, user_id) DO UPDATE
      SET
        role = EXCLUDED.role,
        is_active = TRUE,
        provisioned_by = v_reviewer,
        specialization = COALESCE(EXCLUDED.specialization, public.campus_memberships.specialization),
        campus_identifier = COALESCE(EXCLUDED.campus_identifier, public.campus_memberships.campus_identifier),
        campus_department = COALESCE(EXCLUDED.campus_department, public.campus_memberships.campus_department)
    RETURNING id INTO v_membership_id;

    INSERT INTO public.user_preferences (user_id, active_campus_id)
    VALUES (v_req.user_id, v_req.campus_id)
    ON CONFLICT (user_id) DO UPDATE
      SET active_campus_id = EXCLUDED.active_campus_id;
  END IF;

  INSERT INTO public.notifications (campus_id, user_id, type, title, body, link_url)
  VALUES (
    v_req.campus_id,
    v_req.user_id,
    CASE WHEN p_decision = 'APPROVED' THEN 'ROLE_ACCESS_APPROVED' ELSE 'ROLE_ACCESS_REJECTED' END,
    CASE
      WHEN p_decision = 'APPROVED' THEN format('Access approved: %s', v_req.requested_role)
      ELSE format('Access request %s: %s', LOWER(p_decision), v_req.requested_role)
    END,
    CASE
      WHEN p_decision = 'APPROVED' THEN format('Your request for %s workspace access has been approved.', v_req.requested_role)
      ELSE COALESCE(NULLIF(TRIM(COALESCE(p_review_notes, '')), ''), 'Your role access request was not approved by the campus administrator.')
    END,
    '/dashboard'
  );

  INSERT INTO public.audit_logs (campus_id, actor_id, action, target_table, target_id, metadata)
  VALUES (
    v_req.campus_id,
    v_reviewer,
    CASE WHEN p_decision = 'APPROVED' THEN 'ROLE_ACCESS_REQUEST_APPROVED' ELSE 'ROLE_ACCESS_REQUEST_REJECTED' END,
    'role_access_requests',
    v_req.id,
    jsonb_build_object(
      'request_user_id', v_req.user_id,
      'requested_role', v_req.requested_role,
      'decision', p_decision,
      'membership_id', v_membership_id
    )
  );

  RETURN jsonb_build_object(
    'request_id', v_req.id,
    'status', p_decision,
    'membership_id', v_membership_id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.review_role_access_request(UUID, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.review_role_access_request(UUID, TEXT, TEXT) TO authenticated;

-- Additive verified GeoJSON footprint & provenance columns for buildings
ALTER TABLE public.buildings
  ADD COLUMN IF NOT EXISTS footprint_geojson JSONB,
  ADD COLUMN IF NOT EXISTS footprint_source TEXT,
  ADD COLUMN IF NOT EXISTS footprint_verified_at TIMESTAMPTZ;

-- Performance indexes for hot queries in session/app-shell & work_orders
CREATE INDEX IF NOT EXISTS idx_notifications_user_campus_created
  ON public.notifications(user_id, campus_id, is_read, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_work_orders_campus_status
  ON public.work_orders(campus_id, status);
