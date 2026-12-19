-- 0009_fix_membership_delete_trigger.sql
-- Hardens prevent_membership_self_escalation() and restores BEFORE DELETE RETURN OLD:
-- 1. Distinguishes trusted postgres/service_role operations from unauthenticated anon requests.
-- 2. Serializes per-campus admin updates/deletes via FOR UPDATE lock on public.campuses.
-- 3. Counts only active ADMINISTRATOR memberships backed by existing profiles/auth.users accounts.
-- 4. Prevents cross-campus campus_id or user_id reassignment on UPDATE.

CREATE OR REPLACE FUNCTION public.prevent_membership_self_escalation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_other_admins INTEGER;
  v_is_privileged_backend BOOLEAN;
BEGIN
  v_is_privileged_backend := (
    current_user IN ('postgres', 'supabase_admin', 'service_role')
    OR COALESCE(NULLIF(current_setting('request.jwt.claim.role', true), ''), '') = 'service_role'
  );

  -- Only trusted privileged backend/cascade contexts may bypass auth.uid() when null
  IF auth.uid() IS NULL THEN
    IF NOT v_is_privileged_backend THEN
      RAISE EXCEPTION 'Authentication required to modify campus memberships';
    END IF;
    IF TG_OP = 'DELETE' THEN
      RETURN OLD;
    END IF;
    RETURN NEW;
  END IF;

  IF NOT app.is_campus_admin(OLD.campus_id) THEN
    RAISE EXCEPTION 'Only campus administrators can modify campus memberships or roles';
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF NEW.campus_id <> OLD.campus_id THEN
      RAISE EXCEPTION 'Cannot transfer a membership across campuses';
    END IF;
    IF NEW.user_id <> OLD.user_id THEN
      RAISE EXCEPTION 'Cannot reassign a membership to another user';
    END IF;
  END IF;

  -- Serialize concurrent admin demotions/deletions per campus and verify valid existing accounts
  IF OLD.role = 'ADMINISTRATOR' AND OLD.is_active = TRUE THEN
    IF TG_OP = 'DELETE' OR (TG_OP = 'UPDATE' AND (NEW.role <> 'ADMINISTRATOR' OR NEW.is_active = FALSE)) THEN
      PERFORM 1 FROM public.campuses c WHERE c.id = OLD.campus_id FOR UPDATE;

      SELECT COUNT(*)
      INTO v_other_admins
      FROM public.campus_memberships cm
      JOIN public.profiles p ON p.id = cm.user_id
      JOIN auth.users u ON u.id = cm.user_id
      WHERE cm.campus_id = OLD.campus_id
        AND cm.role = 'ADMINISTRATOR'
        AND cm.is_active = TRUE
        AND cm.id <> OLD.id;

      IF v_other_admins = 0 THEN
        RAISE EXCEPTION 'Cannot remove or demote the last active campus administrator';
      END IF;
    END IF;
  END IF;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;

  RETURN NEW;
END;
$$;
