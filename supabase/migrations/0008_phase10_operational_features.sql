-- 0008_phase10_operational_features.sql
-- Additive Phase 10 schema for technician metadata, campus-specific identifiers,
-- preventive maintenance schedules/logs, room allocation scheduling,
-- advanced announcements, and strict TECHNICIAN-only RPC assignment.

-- 1. Technician specialization/availability & campus-specific institutional metadata
ALTER TABLE public.campus_memberships
  ADD COLUMN IF NOT EXISTS specialization TEXT,
  ADD COLUMN IF NOT EXISTS availability_status TEXT NOT NULL DEFAULT 'UNSPECIFIED'
    CHECK (availability_status IN ('UNSPECIFIED', 'AVAILABLE', 'BUSY', 'ON_LEAVE', 'OFF_DUTY')),
  ADD COLUMN IF NOT EXISTS campus_identifier TEXT,
  ADD COLUMN IF NOT EXISTS campus_department TEXT,
  ADD COLUMN IF NOT EXISTS campus_academic_year TEXT;

-- 2. Room allocation date ranges, time slots & safe archival
ALTER TABLE public.room_allocations
  ADD COLUMN IF NOT EXISTS starts_on DATE,
  ADD COLUMN IF NOT EXISTS ends_on DATE,
  ADD COLUMN IF NOT EXISTS time_slot TEXT,
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;

-- 3. Preventive Maintenance Schedules
CREATE TABLE IF NOT EXISTS public.preventive_schedules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  campus_id UUID NOT NULL REFERENCES public.campuses(id) ON DELETE CASCADE,
  asset_id UUID REFERENCES public.assets(id) ON DELETE CASCADE,
  location_id UUID REFERENCES public.locations(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  frequency_days INTEGER NOT NULL CHECK (frequency_days BETWEEN 1 AND 730),
  next_due_date DATE NOT NULL,
  last_completed_at TIMESTAMPTZ,
  assigned_technician_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  notes TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  last_triggered_for_due_date DATE,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_preventive_schedules_campus_due
  ON public.preventive_schedules(campus_id, is_active, next_due_date);

DROP TRIGGER IF EXISTS trg_preventive_schedules_updated_at ON public.preventive_schedules;
CREATE TRIGGER trg_preventive_schedules_updated_at
BEFORE UPDATE ON public.preventive_schedules
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.preventive_schedules ENABLE ROW LEVEL SECURITY;

CREATE POLICY preventive_schedules_select ON public.preventive_schedules FOR SELECT TO authenticated
  USING (app.is_campus_member(campus_id));
CREATE POLICY preventive_schedules_insert ON public.preventive_schedules FOR INSERT TO authenticated
  WITH CHECK (app.is_campus_admin(campus_id));
CREATE POLICY preventive_schedules_update ON public.preventive_schedules FOR UPDATE TO authenticated
  USING (app.is_campus_admin(campus_id)) WITH CHECK (app.is_campus_admin(campus_id));
CREATE POLICY preventive_schedules_delete ON public.preventive_schedules FOR DELETE TO authenticated
  USING (app.is_campus_admin(campus_id));

-- 4. Preventive Service History Logs
CREATE TABLE IF NOT EXISTS public.preventive_service_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  campus_id UUID NOT NULL REFERENCES public.campuses(id) ON DELETE CASCADE,
  schedule_id UUID NOT NULL REFERENCES public.preventive_schedules(id) ON DELETE CASCADE,
  asset_id UUID REFERENCES public.assets(id) ON DELETE SET NULL,
  performed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  performed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  summary TEXT NOT NULL,
  work_order_id UUID REFERENCES public.work_orders(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_preventive_service_logs_schedule
  ON public.preventive_service_logs(schedule_id, performed_at DESC);

ALTER TABLE public.preventive_service_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY preventive_service_logs_select ON public.preventive_service_logs FOR SELECT TO authenticated
  USING (app.is_campus_member(campus_id));
CREATE POLICY preventive_service_logs_insert ON public.preventive_service_logs FOR INSERT TO authenticated
  WITH CHECK (app.is_campus_staff(campus_id));

-- 5. Advanced Announcements lifecycle & targeting
ALTER TABLE public.announcements
  ADD COLUMN IF NOT EXISTS category TEXT NOT NULL DEFAULT 'GENERAL_NOTICE'
    CHECK (category IN ('SCHEDULED_MAINTENANCE', 'SERVICE_INTERRUPTION', 'FACILITY_UPDATE', 'GENERAL_NOTICE', 'SAFETY_ADVISORY')),
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'DRAFT'
    CHECK (status IN ('DRAFT', 'SCHEDULED', 'PUBLISHED', 'ARCHIVED')),
  ADD COLUMN IF NOT EXISTS scheduled_for TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS target_roles TEXT[] NOT NULL DEFAULT ARRAY['STUDENT', 'FACULTY', 'TECHNICIAN', 'ADMINISTRATOR']::TEXT[],
  ADD COLUMN IF NOT EXISTS target_department_ids UUID[] NOT NULL DEFAULT ARRAY[]::UUID[],
  ADD COLUMN IF NOT EXISTS notifications_dispatched_at TIMESTAMPTZ;

-- Preserve compatibility for any pre-existing published or expired announcements
UPDATE public.announcements
SET status = CASE
  WHEN expires_at IS NOT NULL AND expires_at < NOW() THEN 'ARCHIVED'
  WHEN is_published = TRUE THEN 'PUBLISHED'
  ELSE 'DRAFT'
END
WHERE status = 'DRAFT' AND (is_published = TRUE OR (expires_at IS NOT NULL AND expires_at < NOW()));

-- 6. Tighten assign_work_order RPC to enforce active TECHNICIAN-only role at DB layer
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

  IF v_tech_role IS DISTINCT FROM 'TECHNICIAN' THEN
    RAISE EXCEPTION 'Selected assignee must be an active campus technician';
  END IF;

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

  IF v_issue.status IN ('SUBMITTED', 'UNDER_REVIEW', 'REOPENED', 'ASSIGNED') THEN
    UPDATE public.issues SET status = 'ASSIGNED' WHERE id = p_issue_id;

    INSERT INTO public.issue_status_history (
      campus_id, issue_id, previous_status, new_status, actor_id, reason
    ) VALUES (
      v_issue.campus_id, p_issue_id, v_issue.status, 'ASSIGNED', v_uid, p_note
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

  INSERT INTO public.notifications (campus_id, user_id, type, title, body, link_url, related_issue_id)
  VALUES (
    v_issue.campus_id,
    p_technician_id,
    'WORK_ORDER_ASSIGNED',
    format('New work order: %s', v_issue.reference_code),
    format('You have been assigned to "%s". Review and accept the task.', v_issue.title),
    '/work-orders',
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

  RETURN jsonb_build_object('work_order_id', v_work_order_id, 'issue_id', p_issue_id);
END;
$$;
