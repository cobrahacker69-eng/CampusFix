-- 0003_security_functions_and_triggers.sql
-- Role helpers, privilege-escalation guards, state machine enforcement, and transactional RPCs.

CREATE SCHEMA IF NOT EXISTS app;

-- Returns the caller's active role within a specific campus
CREATE OR REPLACE FUNCTION app.current_user_role(p_campus_id UUID)
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT cm.role
  FROM public.campus_memberships cm
  WHERE cm.campus_id = p_campus_id
    AND cm.user_id = auth.uid()
    AND cm.is_active = TRUE
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION app.is_campus_member(p_campus_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.campus_memberships cm
    WHERE cm.campus_id = p_campus_id
      AND cm.user_id = auth.uid()
      AND cm.is_active = TRUE
  );
$$;

CREATE OR REPLACE FUNCTION app.is_campus_staff(p_campus_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.campus_memberships cm
    WHERE cm.campus_id = p_campus_id
      AND cm.user_id = auth.uid()
      AND cm.is_active = TRUE
      AND cm.role IN ('TECHNICIAN', 'ADMINISTRATOR')
  );
$$;

CREATE OR REPLACE FUNCTION app.is_campus_admin(p_campus_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.campus_memberships cm
    WHERE cm.campus_id = p_campus_id
      AND cm.user_id = auth.uid()
      AND cm.is_active = TRUE
      AND cm.role = 'ADMINISTRATOR'
  );
$$;

CREATE OR REPLACE FUNCTION app.is_assigned_technician(p_issue_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.work_orders wo
    WHERE wo.issue_id = p_issue_id
      AND wo.technician_id = auth.uid()
      AND wo.status IN ('PENDING_ACCEPTANCE', 'ACCEPTED', 'IN_PROGRESS', 'COMPLETED')
  );
$$;

-- Trigger: Provision profile, preferences, and strictly STUDENT membership on auth signup
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_campus_id UUID;
  v_institution TEXT;
BEGIN
  v_institution := COALESCE(
    NULLIF(TRIM(NEW.raw_user_meta_data ->> 'institution'), ''),
    'Northbridge Polytechnic University'
  );

  INSERT INTO public.profiles (
    id,
    full_name,
    email,
    institution,
    enrollment_or_employee_id,
    academic_department,
    academic_year,
    contact_number
  )
  VALUES (
    NEW.id,
    COALESCE(NULLIF(TRIM(NEW.raw_user_meta_data ->> 'full_name'), ''), split_part(COALESCE(NEW.email, 'User'), '@', 1)),
    COALESCE(NEW.email, ''),
    v_institution,
    NULLIF(TRIM(NEW.raw_user_meta_data ->> 'enrollment_or_employee_id'), ''),
    NULLIF(TRIM(NEW.raw_user_meta_data ->> 'academic_department'), ''),
    NULLIF(TRIM(NEW.raw_user_meta_data ->> 'academic_year'), ''),
    NULLIF(TRIM(NEW.raw_user_meta_data ->> 'contact_number'), '')
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.user_preferences (user_id)
  VALUES (NEW.id)
  ON CONFLICT (user_id) DO NOTHING;

  -- Bind to default active campus strictly with STUDENT role (never honor client role claims)
  SELECT id INTO v_campus_id
  FROM public.campuses
  WHERE is_active = TRUE
  ORDER BY created_at ASC
  LIMIT 1;

  IF v_campus_id IS NOT NULL THEN
    INSERT INTO public.campus_memberships (campus_id, user_id, role, is_active)
    VALUES (v_campus_id, NEW.id, 'STUDENT', TRUE)
    ON CONFLICT (campus_id, user_id) DO NOTHING;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();

-- Trigger: Prevent self-role escalation or membership tampering
CREATE OR REPLACE FUNCTION public.prevent_membership_self_escalation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  -- Service role / postgres superuser bypasses auth.uid() when null
  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  IF NOT app.is_campus_admin(OLD.campus_id) THEN
    RAISE EXCEPTION 'Only campus administrators can modify campus memberships or roles';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_membership_escalation ON public.campus_memberships;
CREATE TRIGGER trg_prevent_membership_escalation
BEFORE UPDATE OR DELETE ON public.campus_memberships
FOR EACH ROW EXECUTE FUNCTION public.prevent_membership_self_escalation();

-- Trigger: Generate human-readable reference code CF-YYYY-NNNN
CREATE OR REPLACE FUNCTION public.assign_issue_reference_code()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_seq BIGINT;
BEGIN
  IF NEW.reference_code IS NULL OR NEW.reference_code = '' THEN
    v_seq := nextval('public.issue_reference_seq');
    NEW.reference_code := format('CF-%s-%s', to_char(NOW(), 'YYYY'), lpad(v_seq::text, 4, '0'));
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_assign_issue_reference ON public.issues;
CREATE TRIGGER trg_assign_issue_reference
BEFORE INSERT ON public.issues
FOR EACH ROW EXECUTE FUNCTION public.assign_issue_reference_code();

-- Trigger: Validate issue status transitions at DB level
CREATE OR REPLACE FUNCTION public.validate_issue_status_transition()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_valid BOOLEAN := FALSE;
BEGIN
  IF OLD.status = NEW.status THEN
    RETURN NEW;
  END IF;

  v_valid := CASE OLD.status
    WHEN 'SUBMITTED' THEN NEW.status IN ('UNDER_REVIEW', 'ASSIGNED', 'DUPLICATE', 'REJECTED')
    WHEN 'UNDER_REVIEW' THEN NEW.status IN ('ASSIGNED', 'DUPLICATE', 'REJECTED')
    WHEN 'ASSIGNED' THEN NEW.status IN ('IN_PROGRESS', 'UNDER_REVIEW', 'REJECTED', 'DUPLICATE')
    WHEN 'IN_PROGRESS' THEN NEW.status IN ('RESOLVED_AWAITING_VERIFICATION', 'ASSIGNED')
    WHEN 'RESOLVED_AWAITING_VERIFICATION' THEN NEW.status IN ('CLOSED', 'REOPENED')
    WHEN 'REOPENED' THEN NEW.status IN ('ASSIGNED', 'IN_PROGRESS', 'UNDER_REVIEW', 'REJECTED')
    WHEN 'CLOSED' THEN NEW.status IN ('REOPENED')
    WHEN 'REJECTED' THEN NEW.status IN ('REOPENED')
    WHEN 'DUPLICATE' THEN NEW.status IN ('REOPENED')
    ELSE FALSE
  END;

  IF NOT v_valid THEN
    RAISE EXCEPTION 'Invalid issue status transition from % to %', OLD.status, NEW.status;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_issue_transition ON public.issues;
CREATE TRIGGER trg_validate_issue_transition
BEFORE UPDATE OF status ON public.issues
FOR EACH ROW EXECUTE FUNCTION public.validate_issue_status_transition();

-- Trigger: Sync confirmation_count atomically
CREATE OR REPLACE FUNCTION public.sync_issue_confirmation_count()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_issue_id UUID;
  v_total INTEGER;
BEGIN
  v_issue_id := COALESCE(NEW.issue_id, OLD.issue_id);
  SELECT COUNT(*) INTO v_total FROM public.issue_confirmations WHERE issue_id = v_issue_id;
  UPDATE public.issues
  SET confirmation_count = GREATEST(1, v_total)
  WHERE id = v_issue_id;
  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_confirmations ON public.issue_confirmations;
CREATE TRIGGER trg_sync_confirmations
AFTER INSERT OR DELETE ON public.issue_confirmations
FOR EACH ROW EXECUTE FUNCTION public.sync_issue_confirmation_count();

-- RPC: Atomically confirm an existing issue (1 per user, enforced by unique constraint)
CREATE OR REPLACE FUNCTION public.confirm_existing_issue(p_issue_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_issue RECORD;
  v_count INTEGER;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT id, campus_id, status, title, reference_code
  INTO v_issue
  FROM public.issues
  WHERE id = p_issue_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Issue not found';
  END IF;

  IF NOT app.is_campus_member(v_issue.campus_id) THEN
    RAISE EXCEPTION 'Forbidden: cross-campus access denied';
  END IF;

  IF v_issue.status IN ('CLOSED', 'REJECTED', 'DUPLICATE') THEN
    RAISE EXCEPTION 'Cannot confirm an inactive issue';
  END IF;

  INSERT INTO public.issue_confirmations (campus_id, issue_id, user_id)
  VALUES (v_issue.campus_id, v_issue.id, v_uid)
  ON CONFLICT (issue_id, user_id) DO NOTHING;

  SELECT confirmation_count INTO v_count FROM public.issues WHERE id = v_issue.id;

  RETURN jsonb_build_object(
    'issue_id', v_issue.id,
    'reference_code', v_issue.reference_code,
    'confirmation_count', v_count
  );
END;
$$;
