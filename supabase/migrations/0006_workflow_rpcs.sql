-- 0006_workflow_rpcs.sql
-- Transactional RPCs for duplicate detection, issue status transitions, and work order assignment.

-- Privacy-safe active duplicate issue recommendation query
CREATE OR REPLACE FUNCTION public.find_duplicate_issues(
  p_campus_id UUID,
  p_building_id UUID,
  p_location_id UUID,
  p_asset_id UUID,
  p_category_id UUID,
  p_normalized_text TEXT
)
RETURNS TABLE (
  issue_id UUID,
  reference_code TEXT,
  title TEXT,
  status TEXT,
  priority TEXT,
  confirmation_count INTEGER,
  created_at TIMESTAMPTZ,
  building_name TEXT,
  location_label TEXT,
  category_name TEXT,
  similarity_score NUMERIC
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_window_days INTEGER := 30;
BEGIN
  IF NOT app.is_campus_member(p_campus_id) THEN
    RAISE EXCEPTION 'Forbidden: cross-campus access denied';
  END IF;

  SELECT COALESCE(duplicate_window_days, 30) INTO v_window_days
  FROM public.maintenance_rules
  WHERE campus_id = p_campus_id;

  RETURN QUERY
  SELECT
    i.id AS issue_id,
    i.reference_code,
    i.title,
    i.status,
    i.priority,
    i.confirmation_count,
    i.created_at,
    b.name AS building_name,
    CASE
      WHEN i.is_privacy_restricted = TRUE AND i.reporter_id <> auth.uid() AND NOT app.is_campus_staff(p_campus_id)
        THEN CONCAT(b.name, ' — ', i.floor_label, ' (Private Residential Area)')
      WHEN l.id IS NOT NULL
        THEN CONCAT(l.room_code, ' · ', l.name)
      ELSE CONCAT(b.name, ' — ', i.floor_label)
    END AS location_label,
    c.name AS category_name,
    ROUND((
      (CASE WHEN p_asset_id IS NOT NULL AND i.asset_id = p_asset_id THEN 0.45 ELSE 0 END) +
      (CASE WHEN p_location_id IS NOT NULL AND i.location_id = p_location_id THEN 0.30 ELSE 0 END) +
      (CASE WHEN i.building_id = p_building_id AND i.category_id = p_category_id THEN 0.20 ELSE 0 END) +
      (CASE WHEN LENGTH(COALESCE(p_normalized_text, '')) >= 6
        THEN LEAST(0.45, similarity(i.normalized_text, p_normalized_text)::numeric * 0.60)
        ELSE 0 END)
    )::numeric, 3) AS similarity_score
  FROM public.issues i
  JOIN public.buildings b ON b.id = i.building_id
  JOIN public.issue_categories c ON c.id = i.category_id
  LEFT JOIN public.locations l ON l.id = i.location_id
  WHERE i.campus_id = p_campus_id
    AND i.status NOT IN ('CLOSED', 'REJECTED', 'DUPLICATE')
    AND i.created_at >= NOW() - make_interval(days => v_window_days)
    AND (
      (p_asset_id IS NOT NULL AND i.asset_id = p_asset_id)
      OR (p_location_id IS NOT NULL AND i.location_id = p_location_id AND i.category_id = p_category_id)
      OR (i.building_id = p_building_id AND i.category_id = p_category_id AND similarity(i.normalized_text, COALESCE(p_normalized_text, '')) >= 0.22)
      OR (LENGTH(COALESCE(p_normalized_text, '')) >= 8 AND similarity(i.normalized_text, p_normalized_text) >= 0.35)
    )
  ORDER BY similarity_score DESC, i.confirmation_count DESC, i.created_at DESC
  LIMIT 5;
END;
$$;

-- Transactional status transition with role validation, history, audit log, and notifications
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
  v_is_tech BOOLEAN;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT * INTO v_issue FROM public.issues WHERE id = p_issue_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Issue not found';
  END IF;

  v_role := app.current_user_role(v_issue.campus_id);
  IF v_role IS NULL THEN
    RAISE EXCEPTION 'Forbidden: not a member of this campus';
  END IF;

  v_is_tech := app.is_assigned_technician(p_issue_id);

  -- Authorization rules per target state
  IF p_new_status IN ('UNDER_REVIEW', 'ASSIGNED', 'REJECTED', 'DUPLICATE') THEN
    IF v_role <> 'ADMINISTRATOR' THEN
      RAISE EXCEPTION 'Only administrators can perform this status transition';
    END IF;
  ELSIF p_new_status IN ('IN_PROGRESS', 'RESOLVED_AWAITING_VERIFICATION') THEN
    IF v_role <> 'ADMINISTRATOR' AND NOT v_is_tech THEN
      RAISE EXCEPTION 'Only assigned technicians or administrators can update repair progress';
    END IF;
  ELSIF p_new_status = 'CLOSED' THEN
    IF v_issue.reporter_id = v_uid THEN
      p_closure_type := 'VERIFIED_BY_REPORTER';
    ELSIF v_role = 'ADMINISTRATOR' THEN
      IF NULLIF(TRIM(COALESCE(p_reason, '')), '') IS NULL THEN
        RAISE EXCEPTION 'Administrative closure requires a documented explanation';
      END IF;
      p_closure_type := COALESCE(p_closure_type, 'ADMIN_CLOSED');
    ELSE
      RAISE EXCEPTION 'Only the issue reporter or a campus administrator can close an issue';
    END IF;
  ELSIF p_new_status = 'REOPENED' THEN
    IF v_issue.reporter_id <> v_uid AND v_role <> 'ADMINISTRATOR' THEN
      RAISE EXCEPTION 'Only the reporter or an administrator can reopen an issue';
    END IF;
    IF NULLIF(TRIM(COALESCE(p_reason, '')), '') IS NULL THEN
      RAISE EXCEPTION 'Reopening an issue requires an explanation';
    END IF;
  END IF;

  UPDATE public.issues
  SET
    status = p_new_status,
    resolved_at = CASE
      WHEN p_new_status = 'RESOLVED_AWAITING_VERIFICATION' THEN NOW()
      WHEN p_new_status = 'REOPENED' THEN NULL
      ELSE resolved_at
    END,
    closed_at = CASE
      WHEN p_new_status = 'CLOSED' THEN NOW()
      WHEN p_new_status = 'REOPENED' THEN NULL
      ELSE closed_at
    END,
    closure_type = CASE
      WHEN p_new_status = 'CLOSED' THEN p_closure_type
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

  -- Notify reporter when status changes (if actor is not reporter)
  IF v_issue.reporter_id <> v_uid THEN
    INSERT INTO public.notifications (campus_id, user_id, type, title, body, link_url, related_issue_id)
    VALUES (
      v_issue.campus_id,
      v_issue.reporter_id,
      CASE WHEN p_new_status = 'RESOLVED_AWAITING_VERIFICATION' THEN 'VERIFICATION_REQUEST' ELSE 'STATUS_CHANGE' END,
      format('%s updated to %s', v_issue.reference_code, replace(p_new_status, '_', ' ')),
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

-- Transactional work order assignment/reassignment
CREATE OR REPLACE FUNCTION public.assign_work_order(
  p_issue_id UUID,
  p_technician_id UUID,
  p_department_id UUID DEFAULT NULL,
  p_note TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_issue RECORD;
  v_tech_role TEXT;
  v_work_order_id UUID;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT * INTO v_issue FROM public.issues WHERE id = p_issue_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Issue not found';
  END IF;

  IF NOT app.is_campus_admin(v_issue.campus_id) THEN
    RAISE EXCEPTION 'Only campus administrators can assign work orders';
  END IF;

  SELECT role INTO v_tech_role
  FROM public.campus_memberships
  WHERE campus_id = v_issue.campus_id
    AND user_id = p_technician_id
    AND is_active = TRUE;

  IF v_tech_role NOT IN ('TECHNICIAN', 'ADMINISTRATOR') THEN
    RAISE EXCEPTION 'Selected assignee is not an active campus technician';
  END IF;

  -- Mark prior active work orders as reassigned
  UPDATE public.work_orders
  SET status = 'REASSIGNED'
  WHERE issue_id = p_issue_id
    AND status IN ('PENDING_ACCEPTANCE', 'ACCEPTED', 'IN_PROGRESS');

  INSERT INTO public.work_orders (
    campus_id, issue_id, technician_id, assigned_by, department_id, status, repair_notes
  ) VALUES (
    v_issue.campus_id, p_issue_id, p_technician_id, v_uid, p_department_id, 'PENDING_ACCEPTANCE', p_note
  )
  RETURNING id INTO v_work_order_id;

  IF v_issue.status <> 'ASSIGNED' THEN
    UPDATE public.issues SET status = 'ASSIGNED' WHERE id = p_issue_id;
    INSERT INTO public.issue_status_history (
      campus_id, issue_id, previous_status, new_status, actor_id, reason
    ) VALUES (
      v_issue.campus_id, p_issue_id, v_issue.status, 'ASSIGNED', v_uid, COALESCE(p_note, 'Assigned to technician')
    );
  END IF;

  INSERT INTO public.audit_logs (campus_id, actor_id, action, target_table, target_id, metadata)
  VALUES (
    v_issue.campus_id,
    v_uid,
    'WORK_ORDER_ASSIGNED',
    'work_orders',
    v_work_order_id,
    jsonb_build_object('issue_id', p_issue_id, 'technician_id', p_technician_id)
  );

  -- Notify technician and reporter
  INSERT INTO public.notifications (campus_id, user_id, type, title, body, link_url, related_issue_id)
  VALUES (
    v_issue.campus_id,
    p_technician_id,
    'ASSIGNMENT',
    format('New work order: %s', v_issue.reference_code),
    format('You were assigned to "%s". Please review and accept.', v_issue.title),
    format('/work-orders'),
    p_issue_id
  );

  IF v_issue.reporter_id <> v_uid THEN
    INSERT INTO public.notifications (campus_id, user_id, type, title, body, link_url, related_issue_id)
    VALUES (
      v_issue.campus_id,
      v_issue.reporter_id,
      'STATUS_CHANGE',
      format('%s assigned to technician', v_issue.reference_code),
      format('A maintenance technician has been assigned to "%s".', v_issue.title),
      format('/issues/%s', p_issue_id),
      p_issue_id
    );
  END IF;

  RETURN jsonb_build_object(
    'work_order_id', v_work_order_id,
    'issue_id', p_issue_id,
    'status', 'ASSIGNED'
  );
END;
$$;
