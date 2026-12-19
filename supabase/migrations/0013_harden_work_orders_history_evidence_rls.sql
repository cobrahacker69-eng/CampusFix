-- Phase 21 Security Gate: Restrict direct Supabase REST access on work_orders,
-- unverified repair_evidence, and raw issue_status_history reasons from non-staff.

DROP POLICY IF EXISTS work_orders_select ON public.work_orders;
CREATE POLICY work_orders_select ON public.work_orders FOR SELECT TO authenticated
  USING (
    app.is_campus_admin(campus_id)
    OR (
      app.is_campus_member(campus_id)
      AND technician_id = auth.uid()
      AND status IN ('PENDING_ACCEPTANCE', 'ACCEPTED', 'IN_PROGRESS', 'COMPLETED')
    )
  );

DROP POLICY IF EXISTS evidence_select ON public.repair_evidence;
CREATE POLICY evidence_select ON public.repair_evidence FOR SELECT TO authenticated
  USING (
    app.is_campus_admin(campus_id)
    OR (
      app.is_campus_member(campus_id)
      AND uploaded_by = auth.uid()
      AND app.is_assigned_technician(issue_id)
    )
    OR (
      app.is_campus_member(campus_id)
      AND EXISTS (
        SELECT 1
        FROM public.issues i
        WHERE i.id = issue_id
          AND i.reporter_id = auth.uid()
          AND i.status = 'CLOSED'
      )
    )
  );

DROP POLICY IF EXISTS history_select ON public.issue_status_history;
CREATE POLICY history_select ON public.issue_status_history FOR SELECT TO authenticated
  USING (
    app.is_campus_admin(campus_id)
    OR app.is_assigned_technician(issue_id)
  );

-- Safe, sanitized timeline RPC for authorized non-staff viewers (no internal notes/actor PII)
CREATE OR REPLACE FUNCTION public.get_sanitized_issue_history(p_issue_id UUID)
RETURNS TABLE (
  id UUID,
  previous_status TEXT,
  new_status TEXT,
  reason TEXT,
  closure_type TEXT,
  created_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_issue RECORD;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT i.id, i.campus_id, i.reporter_id, i.is_privacy_restricted
  INTO v_issue
  FROM public.issues i
  WHERE i.id = p_issue_id;

  IF NOT FOUND OR NOT app.is_campus_member(v_issue.campus_id) THEN
    RAISE EXCEPTION 'Issue not found';
  END IF;

  IF v_issue.is_privacy_restricted
     AND v_issue.reporter_id <> v_uid
     AND NOT app.is_campus_admin(v_issue.campus_id)
     AND NOT app.is_assigned_technician(v_issue.id) THEN
    RAISE EXCEPTION 'Forbidden';
  END IF;

  RETURN QUERY
  SELECT
    h.id,
    h.previous_status::TEXT,
    h.new_status::TEXT,
    CASE h.new_status::TEXT
      WHEN 'SUBMITTED' THEN 'Report submitted to campus maintenance.'
      WHEN 'UNDER_REVIEW' THEN 'Report is under administrator review.'
      WHEN 'ASSIGNED' THEN 'Assigned to a campus maintenance technician.'
      WHEN 'IN_PROGRESS' THEN 'Repair work is in progress.'
      WHEN 'RESOLVED_AWAITING_VERIFICATION' THEN 'Repair completed and submitted for administrator verification.'
      WHEN 'REOPENED' THEN 'Returned for additional repair work following administrator review.'
      ELSE h.reason
    END AS reason,
    h.closure_type::TEXT,
    h.created_at
  FROM public.issue_status_history h
  WHERE h.issue_id = p_issue_id
  ORDER BY h.created_at ASC;
END;
$$;

REVOKE ALL ON FUNCTION public.get_sanitized_issue_history(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_sanitized_issue_history(UUID) TO authenticated;
