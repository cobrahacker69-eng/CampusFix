-- 0010_fix_signup_campus_selection.sql
-- Fixes handle_new_auth_user() so public signups honor validated active campus_slug/campus_id
-- metadata, default to MSRIT (msrit-bengaluru) instead of oldest campus (Northbridge),
-- set user_preferences.active_campus_id, and populate campus_identifier/campus_department/campus_academic_year
-- on campus_memberships. Strictly enforces STUDENT role for all public registrations.

CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_campus_id UUID;
  v_campus_name TEXT;
  v_requested_slug TEXT;
  v_requested_id UUID;
  v_institution TEXT;
  v_enroll_id TEXT;
  v_dept TEXT;
  v_year TEXT;
  v_contact TEXT;
BEGIN
  v_requested_slug := NULLIF(LOWER(TRIM(NEW.raw_user_meta_data ->> 'campus_slug')), '');
  BEGIN
    v_requested_id := NULLIF(TRIM(NEW.raw_user_meta_data ->> 'campus_id'), '')::UUID;
  EXCEPTION WHEN invalid_text_representation THEN
    v_requested_id := NULL;
  END;

  -- 1. Try explicit active campus_id if valid
  IF v_requested_id IS NOT NULL THEN
    SELECT id, name INTO v_campus_id, v_campus_name
    FROM public.campuses
    WHERE id = v_requested_id AND is_active = TRUE
    LIMIT 1;
  END IF;

  -- 2. Try explicit active campus_slug if valid
  IF v_campus_id IS NULL AND v_requested_slug IS NOT NULL THEN
    SELECT id, name INTO v_campus_id, v_campus_name
    FROM public.campuses
    WHERE slug = v_requested_slug AND is_active = TRUE
    LIMIT 1;
  END IF;

  -- 3. Default to MSRIT (msrit-bengaluru) for production registrations; fallback to newest active campus
  IF v_campus_id IS NULL THEN
    SELECT id, name INTO v_campus_id, v_campus_name
    FROM public.campuses
    WHERE slug = 'msrit-bengaluru' AND is_active = TRUE
    LIMIT 1;
  END IF;

  IF v_campus_id IS NULL THEN
    SELECT id, name INTO v_campus_id, v_campus_name
    FROM public.campuses
    WHERE is_active = TRUE
    ORDER BY created_at DESC
    LIMIT 1;
  END IF;

  v_institution := COALESCE(
    NULLIF(TRIM(v_campus_name), ''),
    NULLIF(TRIM(NEW.raw_user_meta_data ->> 'institution'), ''),
    'Ramaiah Institute of Technology (MSRIT Prototype)'
  );
  v_enroll_id := NULLIF(TRIM(NEW.raw_user_meta_data ->> 'enrollment_or_employee_id'), '');
  v_dept := NULLIF(TRIM(NEW.raw_user_meta_data ->> 'academic_department'), '');
  v_year := NULLIF(TRIM(NEW.raw_user_meta_data ->> 'academic_year'), '');
  v_contact := NULLIF(TRIM(NEW.raw_user_meta_data ->> 'contact_number'), '');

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
    v_enroll_id,
    v_dept,
    v_year,
    v_contact
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.user_preferences (user_id, active_campus_id)
  VALUES (NEW.id, v_campus_id)
  ON CONFLICT (user_id) DO UPDATE
    SET active_campus_id = COALESCE(public.user_preferences.active_campus_id, EXCLUDED.active_campus_id);

  -- Bind to resolved active campus strictly with STUDENT role (never honor client role claims)
  IF v_campus_id IS NOT NULL THEN
    INSERT INTO public.campus_memberships (
      campus_id,
      user_id,
      role,
      is_active,
      campus_identifier,
      campus_department,
      campus_academic_year
    )
    VALUES (
      v_campus_id,
      NEW.id,
      'STUDENT',
      TRUE,
      v_enroll_id,
      v_dept,
      v_year
    )
    ON CONFLICT (campus_id, user_id) DO NOTHING;
  END IF;

  RETURN NEW;
END;
$$;
