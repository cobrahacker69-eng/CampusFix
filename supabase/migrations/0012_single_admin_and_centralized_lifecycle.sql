-- 0012_single_admin_and_centralized_lifecycle.sql
-- 1. Protected platform_owner_config table (RLS enabled, no client access) populated dynamically
--    from the existing sole active ADMINISTRATOR membership (zero personal UUIDs hardcoded in git).
-- 2. enforce_single_administrator() trigger restricting ADMINISTRATOR role exclusively to owner_user_id,
--    with recovery restricted to privileged database superuser/admin contexts + local GUC.
-- 3. Restricts role_access_requests.requested_role to ('TECHNICIAN', 'FACULTY').
-- 4. Adds safe archival columns (is_archived, archived_at, archived_reason) on public.issues.
-- 5. Centralizes transition_issue_status() so only ADMINISTRATOR can approve/close or reject repairs,
--    and emits role-specific lifecycle notifications.

CREATE TABLE IF NOT EXISTS public.platform_owner_config (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  owner_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.platform_owner_config ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS platform_owner_config_none ON public.platform_owner_config;
CREATE POLICY platform_owner_config_none ON public.platform_owner_config
  FOR ALL TO authenticated, anon
  USING (FALSE) WITH CHECK (FALSE);

-- Populate dynamically from existing verified active ADMINISTRATOR membership
INSERT INTO public.platform_owner_config (id, owner_user_id)
SELECT 1, cm.user_id
FROM public.campus_memberships cm
JOIN public.profiles p ON p.id = cm.user_id
WHERE cm.role = 'ADMINISTRATOR' AND cm.is_active = TRUE
ORDER BY cm.created_at ASC
LIMIT 1
ON CONFLICT (id) DO NOTHING;

-- Restrict role_access_requests to TECHNICIAN and FACULTY only
ALTER TABLE public.role_access_requests
  DROP CONSTRAINT IF EXISTS role_access_requests_requested_role_check;

ALTER TABLE public.role_access_requests
  ADD CONSTRAINT role_access_requests_requested_role_check
  CHECK (requested_role IN ('TECHNICIAN', 'FACULTY'));

-- Enforce Single Administrator at the database layer
CREATE OR REPLACE FUNCTION public.enforce_single_administrator()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_owner_uuid UUID;
  v_recovery_mode TEXT;
  v_is_superuser_ctx BOOLEAN;
BEGIN
  IF NEW.role = 'ADMINISTRATOR' THEN
    SELECT owner_user_id INTO v_owner_uuid FROM public.platform_owner_config WHERE id = 1;
    IF v_owner_uuid IS NULL OR NEW.user_id <> v_owner_uuid THEN
      v_is_superuser_ctx := (current_user IN ('postgres', 'supabase_admin'));
      v_recovery_mode := COALESCE(NULLIF(current_setting('app.allow_owner_recovery', true), ''), 'off');
      IF NOT (v_is_superuser_ctx AND v_recovery_mode = 'on') THEN
        RAISE EXCEPTION 'Administrator privileges are restricted to the authorized platform owner';
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_single_administrator ON public.campus_memberships;
CREATE TRIGGER trg_enforce_single_administrator
BEFORE INSERT OR UPDATE OF role ON public.campus_memberships
FOR EACH ROW EXECUTE FUNCTION public.enforce_single_administrator();

-- Safe archival support on public.issues
ALTER TABLE public.issues
  ADD COLUMN IF NOT EXISTS is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS archived_reason TEXT;

CREATE INDEX IF NOT EXISTS idx_issues_campus_archived
  ON public.issues(campus_id, is_archived, status);

-- Centralized Administrator-verified transition_issue_status()
CREATE OR REPLACE FUNCTION public.transition_issue_status(
  p_issue_id UUID,
  p_new_status TEXT,
  p_reason TEXT DEFAULT NULL,
  p_closure_type TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_issue RECORD;
  v_role TEXT;
  v_is_assigned_tech BOOLEAN := FALSE;
  v_active_wo RECORD;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT * INTO v_issue FROM public.issues WHERE id = p_issue_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Issue not found';
  END IF;

  SELECT role INTO v_role
  FROM public.campus_memberships
  WHERE campus_id = v_issue.campus_id AND user_id = v_uid AND is_active = TRUE;

  IF v_role IS NULL THEN
    RAISE EXCEPTION 'Forbidden: not an active member of this campus';
  END IF;

  SELECT * INTO v_active_wo
  FROM public.work_orders
  WHERE issue_id = p_issue_id
    AND status IN ('PENDING_ACCEPTANCE', 'ACCEPTED', 'IN_PROGRESS', 'COMPLETED')
  ORDER BY created_at DESC
  LIMIT 1;

  v_is_assigned_tech := (v_active_wo.technician_id = v_uid);

  IF p_new_status IN ('UNDER_REVIEW', 'ASSIGNED', 'REJECTED', 'DUPLICATE') AND v_role <> 'ADMINISTRATOR' THEN
    RAISE EXCEPTION 'Only campus administrators can perform triage or rejection';
  END IF;

  IF p_new_status IN ('IN_PROGRESS', 'RESOLVED_AWAITING_VERIFICATION') AND NOT (v_role = 'ADMINISTRATOR' OR v_is_assigned_tech) THEN
    RAISE EXCEPTION 'Only the assigned technician or an administrator can update repair progress';
  END IF;

  IF p_new_status IN ('CLOSED', 'REOPENED') AND v_role <> 'ADMINISTRATOR' THEN
    RAISE EXCEPTION 'Only campus administrators can verify, reject, or close completed repairs';
  END IF;

  UPDATE public.issues
  SET
    status = p_new_status,
    resolved_at = CASE
      WHEN p_new_status IN ('RESOLVED_AWAITING_VERIFICATION', 'CLOSED') THEN COALESCE(resolved_at, NOW())
      WHEN p_new_status = 'REOPENED' THEN NULL
      ELSE resolved_at
    END,
    closed_at = CASE
      WHEN p_new_status = 'CLOSED' THEN NOW()
      WHEN p_new_status = 'REOPENED' THEN NULL
      ELSE closed_at
    END,
    closure_type = CASE
      WHEN p_new_status = 'CLOSED' THEN COALESCE(p_closure_type, 'ADMIN_VERIFIED')
      WHEN p_new_status = 'REOPENED' THEN NULL
      ELSE closure_type
    END,
    closure_explanation = CASE
      WHEN p_new_status = 'CLOSED' THEN p_reason
      WHEN p_new_status = 'REOPENED' THEN NULL
      ELSE closure_explanation
    END
  WHERE id = p_issue_id;

  INSERT INTO public.issue_status_history (
    campus_id, issue_id, previous_status, new_status, actor_id, reason, closure_type
  ) VALUES (
    v_issue.campus_id, p_issue_id, v_issue.status, p_new_status, v_uid, p_reason, p_closure_type
  );

  INSERT INTO public.audit_logs (campus_id, actor_id, action, target_table, target_id, metadata)
  VALUES (
    v_issue.campus_id,
    v_uid,
    'ISSUE_STATUS_TRANSITION',
    'issues',
    p_issue_id,
    jsonb_build_object(
      'from', v_issue.status,
      'to', p_new_status,
      'reason', p_reason,
      'closure_type', p_closure_type
    )
  );

  -- 1. Technician submits completion -> notify campus ADMINISTRATOR for verification
  IF p_new_status = 'RESOLVED_AWAITING_VERIFICATION' THEN
    INSERT INTO public.notifications (campus_id, user_id, type, title, body, link_url, related_issue_id)
    SELECT
      v_issue.campus_id,
      cm.user_id,
      'VERIFICATION_REQUEST',
      format('%s awaiting admin verification', v_issue.reference_code),
      COALESCE(NULLIF(TRIM(p_reason), ''), format('Technician completed "%s". Review evidence and approve or return.', v_issue.title)),
      format('/issues/%s', p_issue_id),
      p_issue_id
    FROM public.campus_memberships cm
    WHERE cm.campus_id = v_issue.campus_id
      AND cm.role = 'ADMINISTRATOR'
      AND cm.is_active = TRUE
      AND cm.user_id <> v_uid;
  END IF;

  -- 2. Administrator rejects completion -> return work order & notify assigned Technician
  IF p_new_status = 'REOPENED' AND v_issue.status = 'RESOLVED_AWAITING_VERIFICATION' AND v_active_wo.id IS NOT NULL THEN
    UPDATE public.work_orders
    SET status = 'IN_PROGRESS', completed_at = NULL
    WHERE id = v_active_wo.id;

    INSERT INTO public.notifications (campus_id, user_id, type, title, body, link_url, related_issue_id)
    VALUES (
      v_issue.campus_id,
      v_active_wo.technician_id,
      'REPAIR_RETURNED',
      format('%s returned for corrections', v_issue.reference_code),
      COALESCE(NULLIF(TRIM(p_reason), ''), 'Administrator requested additional repair work.'),
      '/work-orders',
      p_issue_id
    );
  END IF;

  -- 3. Notify original reporter on reporter-visible milestones
  IF v_issue.reporter_id <> v_uid AND p_new_status IN ('ASSIGNED', 'IN_PROGRESS', 'CLOSED', 'REJECTED', 'DUPLICATE') THEN
    INSERT INTO public.notifications (campus_id, user_id, type, title, body, link_url, related_issue_id)
    VALUES (
      v_issue.campus_id,
      v_issue.reporter_id,
      CASE WHEN p_new_status = 'CLOSED' THEN 'ISSUE_RESOLVED' ELSE 'STATUS_CHANGE' END,
      CASE
        WHEN p_new_status = 'CLOSED' THEN format('%s resolved & verified', v_issue.reference_code)
        ELSE format('%s updated to %s', v_issue.reference_code, replace(p_new_status, '_', ' '))
      END,
      COALESCE(NULLIF(TRIM(p_reason), ''), format('Issue "%s" moved from %s to %s.', v_issue.title, v_issue.status, p_new_status)),
      format('/issues/%s', p_issue_id),
      p_issue_id
    );
  END IF;

  RETURN jsonb_build_object(
    'issue_id', p_issue_id,
    'previous_status', v_issue.status,
    'new_status', p_new_status
  );
END;
$$;
