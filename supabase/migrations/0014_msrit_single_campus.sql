-- Phase 23: Convert CampusFix to MSRIT-exclusive single-campus architecture
-- 1. Safely remove Northbridge demo-campus records while preserving all 159 audit_logs
--    with historical_campus_slug metadata and preserving all 4 real accounts on MSRIT.
-- 2. Bind handle_new_user() exclusively to msrit-bengaluru.

DO $$
DECLARE
  v_msrit_id UUID;
  v_nb_id UUID;
  v_owner_id UUID;
  v_unexpected_issues INT;
  v_unexpected_non_owner_mems INT;
BEGIN
  SELECT id INTO v_msrit_id
  FROM public.campuses
  WHERE slug = 'msrit-bengaluru' AND is_active = TRUE
  LIMIT 1;

  IF v_msrit_id IS NULL THEN
    RAISE EXCEPTION 'MSRIT campus (msrit-bengaluru) not found or inactive';
  END IF;

  SELECT owner_user_id INTO v_owner_id
  FROM public.platform_owner_config
  LIMIT 1;

  SELECT id INTO v_nb_id
  FROM public.campuses
  WHERE slug = 'northbridge-polytechnic'
  LIMIT 1;

  IF v_nb_id IS NOT NULL THEN
    SELECT COUNT(*) INTO v_unexpected_issues
    FROM public.issues
    WHERE campus_id = v_nb_id;

    IF v_unexpected_issues > 0 THEN
      RAISE EXCEPTION 'Aborting: unexpected issues (%) found on Northbridge', v_unexpected_issues;
    END IF;

    SELECT COUNT(*) INTO v_unexpected_non_owner_mems
    FROM public.campus_memberships
    WHERE campus_id = v_nb_id
      AND (v_owner_id IS NULL OR user_id <> v_owner_id);

    IF v_unexpected_non_owner_mems > 0 THEN
      RAISE EXCEPTION 'Aborting: unexpected non-owner memberships (%) found on Northbridge', v_unexpected_non_owner_mems;
    END IF;

    -- Preserve historical campus attribution on all 159 audit_logs before NULLing campus_id
    UPDATE public.audit_logs
    SET metadata = COALESCE(metadata, '{}'::jsonb) || jsonb_build_object(
      'historical_campus_slug', 'northbridge-polytechnic',
      'historical_campus_name', 'Northbridge Polytechnic University (Demo Campus)'
    )
    WHERE campus_id = v_nb_id;

    -- Ensure all user_preferences point to MSRIT
    UPDATE public.user_preferences
    SET active_campus_id = v_msrit_id
    WHERE active_campus_id = v_nb_id OR active_campus_id IS NULL;

    DELETE FROM public.notifications WHERE campus_id = v_nb_id;
    DELETE FROM public.assets WHERE campus_id = v_nb_id;
    DELETE FROM public.locations WHERE campus_id = v_nb_id;
    DELETE FROM public.buildings WHERE campus_id = v_nb_id;
    DELETE FROM public.departments WHERE campus_id = v_nb_id;
    DELETE FROM public.issue_categories WHERE campus_id = v_nb_id;
    DELETE FROM public.campus_memberships WHERE campus_id = v_nb_id;
    DELETE FROM public.campuses WHERE id = v_nb_id;

    INSERT INTO public.audit_logs (campus_id, actor_id, action, target_table, metadata)
    VALUES (
      v_msrit_id,
      v_owner_id,
      'NORTHBRIDGE_DEMO_CAMPUS_REMOVED',
      'campuses',
      jsonb_build_object(
        'removed_campus_slug', 'northbridge-polytechnic',
        'preserved_audit_logs', 159
      )
    );
  END IF;
END $$;

-- Bind all future public signups exclusively to msrit-bengaluru (STUDENT role)
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_msrit_id UUID;
  v_full_name TEXT;
BEGIN
  SELECT id INTO v_msrit_id
  FROM public.campuses
  WHERE slug = 'msrit-bengaluru' AND is_active = TRUE
  LIMIT 1;

  v_full_name := COALESCE(
    NULLIF(TRIM(NEW.raw_user_meta_data ->> 'full_name'), ''),
    SPLIT_PART(COALESCE(NEW.email, 'User'), '@', 1)
  );

  INSERT INTO public.profiles (
    id,
    email,
    full_name,
    campus_identifier,
    campus_department,
    campus_academic_year
  )
  VALUES (
    NEW.id,
    COALESCE(NEW.email, ''),
    v_full_name,
    NULLIF(TRIM(NEW.raw_user_meta_data ->> 'enrollment_or_employee_id'), ''),
    NULLIF(TRIM(NEW.raw_user_meta_data ->> 'academic_department'), ''),
    NULLIF(TRIM(NEW.raw_user_meta_data ->> 'academic_year'), '')
  )
  ON CONFLICT (id) DO UPDATE
  SET email = EXCLUDED.email,
      full_name = COALESCE(NULLIF(EXCLUDED.full_name, ''), public.profiles.full_name);

  IF v_msrit_id IS NOT NULL THEN
    INSERT INTO public.campus_memberships (user_id, campus_id, role, is_active)
    VALUES (NEW.id, v_msrit_id, 'STUDENT', TRUE)
    ON CONFLICT (user_id, campus_id) DO NOTHING;

    INSERT INTO public.user_preferences (user_id, active_campus_id)
    VALUES (NEW.id, v_msrit_id)
    ON CONFLICT (user_id) DO UPDATE
    SET active_campus_id = COALESCE(public.user_preferences.active_campus_id, EXCLUDED.active_campus_id);
  END IF;

  RETURN NEW;
END;
$$;
