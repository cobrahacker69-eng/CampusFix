-- 0004_rls_policies.sql
-- Enables Row Level Security on every exposed table and defines explicit SELECT, INSERT, UPDATE, DELETE policies.

ALTER TABLE public.campuses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.departments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.campus_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.buildings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.issue_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.issues ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.issue_attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.issue_confirmations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.issue_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.work_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.issue_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.repair_evidence ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.resolution_feedback ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.maintenance_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- 1. Campuses
CREATE POLICY campuses_select ON public.campuses FOR SELECT TO authenticated
  USING (is_active = TRUE OR app.is_campus_member(id));
CREATE POLICY campuses_admin_insert ON public.campuses FOR INSERT TO authenticated
  WITH CHECK (FALSE); -- Managed via provisioning/service role
CREATE POLICY campuses_admin_update ON public.campuses FOR UPDATE TO authenticated
  USING (app.is_campus_admin(id)) WITH CHECK (app.is_campus_admin(id));
CREATE POLICY campuses_admin_delete ON public.campuses FOR DELETE TO authenticated
  USING (FALSE);

-- 2. Departments
CREATE POLICY departments_select ON public.departments FOR SELECT TO authenticated
  USING (app.is_campus_member(campus_id));
CREATE POLICY departments_insert ON public.departments FOR INSERT TO authenticated
  WITH CHECK (app.is_campus_admin(campus_id));
CREATE POLICY departments_update ON public.departments FOR UPDATE TO authenticated
  USING (app.is_campus_admin(campus_id)) WITH CHECK (app.is_campus_admin(campus_id));
CREATE POLICY departments_delete ON public.departments FOR DELETE TO authenticated
  USING (app.is_campus_admin(campus_id));

-- 3. Profiles (Own profile or same-campus staff/admin; never allow viewing unrelated users)
CREATE POLICY profiles_select ON public.profiles FOR SELECT TO authenticated
  USING (
    id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.campus_memberships cm_me
      JOIN public.campus_memberships cm_other ON cm_me.campus_id = cm_other.campus_id
      WHERE cm_me.user_id = auth.uid()
        AND cm_me.is_active = TRUE
        AND cm_me.role IN ('ADMINISTRATOR', 'TECHNICIAN')
        AND cm_other.user_id = profiles.id
    )
  );
CREATE POLICY profiles_insert ON public.profiles FOR INSERT TO authenticated
  WITH CHECK (id = auth.uid());
CREATE POLICY profiles_update ON public.profiles FOR UPDATE TO authenticated
  USING (id = auth.uid()) WITH CHECK (id = auth.uid());
CREATE POLICY profiles_delete ON public.profiles FOR DELETE TO authenticated
  USING (FALSE);

-- 4. Campus Memberships (Users read own; Admins manage campus members; self-escalation blocked by trigger too)
CREATE POLICY memberships_select ON public.campus_memberships FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR app.is_campus_admin(campus_id));
CREATE POLICY memberships_insert ON public.campus_memberships FOR INSERT TO authenticated
  WITH CHECK (app.is_campus_admin(campus_id));
CREATE POLICY memberships_update ON public.campus_memberships FOR UPDATE TO authenticated
  USING (app.is_campus_admin(campus_id)) WITH CHECK (app.is_campus_admin(campus_id));
CREATE POLICY memberships_delete ON public.campus_memberships FOR DELETE TO authenticated
  USING (app.is_campus_admin(campus_id));

-- 5. Buildings
CREATE POLICY buildings_select ON public.buildings FOR SELECT TO authenticated
  USING (app.is_campus_member(campus_id));
CREATE POLICY buildings_insert ON public.buildings FOR INSERT TO authenticated
  WITH CHECK (app.is_campus_admin(campus_id));
CREATE POLICY buildings_update ON public.buildings FOR UPDATE TO authenticated
  USING (app.is_campus_admin(campus_id)) WITH CHECK (app.is_campus_admin(campus_id));
CREATE POLICY buildings_delete ON public.buildings FOR DELETE TO authenticated
  USING (app.is_campus_admin(campus_id));

-- 6. Locations
CREATE POLICY locations_select ON public.locations FOR SELECT TO authenticated
  USING (app.is_campus_member(campus_id));
CREATE POLICY locations_insert ON public.locations FOR INSERT TO authenticated
  WITH CHECK (app.is_campus_admin(campus_id));
CREATE POLICY locations_update ON public.locations FOR UPDATE TO authenticated
  USING (app.is_campus_admin(campus_id)) WITH CHECK (app.is_campus_admin(campus_id));
CREATE POLICY locations_delete ON public.locations FOR DELETE TO authenticated
  USING (app.is_campus_admin(campus_id));

-- 7. Issue Categories
CREATE POLICY categories_select ON public.issue_categories FOR SELECT TO authenticated
  USING (app.is_campus_member(campus_id));
CREATE POLICY categories_insert ON public.issue_categories FOR INSERT TO authenticated
  WITH CHECK (app.is_campus_admin(campus_id));
CREATE POLICY categories_update ON public.issue_categories FOR UPDATE TO authenticated
  USING (app.is_campus_admin(campus_id)) WITH CHECK (app.is_campus_admin(campus_id));
CREATE POLICY categories_delete ON public.issue_categories FOR DELETE TO authenticated
  USING (app.is_campus_admin(campus_id));

-- 8. Assets
CREATE POLICY assets_select ON public.assets FOR SELECT TO authenticated
  USING (app.is_campus_member(campus_id));
CREATE POLICY assets_insert ON public.assets FOR INSERT TO authenticated
  WITH CHECK (app.is_campus_admin(campus_id));
CREATE POLICY assets_update ON public.assets FOR UPDATE TO authenticated
  USING (app.is_campus_admin(campus_id)) WITH CHECK (app.is_campus_admin(campus_id));
CREATE POLICY assets_delete ON public.assets FOR DELETE TO authenticated
  USING (app.is_campus_admin(campus_id));

-- 9. Issues
-- Students/Faculty can read own issues and non-private active/shared issues within their campus;
-- Privacy-restricted (hostel room) issues are only visible to the reporter, assigned technician, or admin.
CREATE POLICY issues_select ON public.issues FOR SELECT TO authenticated
  USING (
    app.is_campus_member(campus_id)
    AND (
      reporter_id = auth.uid()
      OR app.is_campus_admin(campus_id)
      OR app.is_assigned_technician(id)
      OR is_privacy_restricted = FALSE
    )
  );
CREATE POLICY issues_insert ON public.issues FOR INSERT TO authenticated
  WITH CHECK (
    app.is_campus_member(campus_id)
    AND reporter_id = auth.uid()
    AND status = 'SUBMITTED'
  );
CREATE POLICY issues_update ON public.issues FOR UPDATE TO authenticated
  USING (
    app.is_campus_admin(campus_id)
    OR app.is_assigned_technician(id)
    OR (reporter_id = auth.uid() AND status IN ('RESOLVED_AWAITING_VERIFICATION', 'CLOSED'))
  )
  WITH CHECK (
    app.is_campus_admin(campus_id)
    OR app.is_assigned_technician(id)
    OR (reporter_id = auth.uid() AND status IN ('CLOSED', 'REOPENED'))
  );
CREATE POLICY issues_delete ON public.issues FOR DELETE TO authenticated
  USING (FALSE); -- Prevent silent deletion of issues

-- 10. Issue Attachments (Private: visible only to reporter, assigned technician, or campus admin)
CREATE POLICY attachments_select ON public.issue_attachments FOR SELECT TO authenticated
  USING (
    app.is_campus_member(campus_id)
    AND (
      uploaded_by = auth.uid()
      OR app.is_campus_admin(campus_id)
      OR app.is_assigned_technician(issue_id)
      OR EXISTS (SELECT 1 FROM public.issues i WHERE i.id = issue_id AND i.reporter_id = auth.uid())
    )
  );
CREATE POLICY attachments_insert ON public.issue_attachments FOR INSERT TO authenticated
  WITH CHECK (
    app.is_campus_member(campus_id)
    AND uploaded_by = auth.uid()
    AND EXISTS (SELECT 1 FROM public.issues i WHERE i.id = issue_id AND i.reporter_id = auth.uid())
  );
CREATE POLICY attachments_update ON public.issue_attachments FOR UPDATE TO authenticated
  USING (FALSE);
CREATE POLICY attachments_delete ON public.issue_attachments FOR DELETE TO authenticated
  USING (app.is_campus_admin(campus_id));

-- 11. Issue Confirmations
CREATE POLICY confirmations_select ON public.issue_confirmations FOR SELECT TO authenticated
  USING (app.is_campus_member(campus_id));
CREATE POLICY confirmations_insert ON public.issue_confirmations FOR INSERT TO authenticated
  WITH CHECK (app.is_campus_member(campus_id) AND user_id = auth.uid());
CREATE POLICY confirmations_update ON public.issue_confirmations FOR UPDATE TO authenticated
  USING (FALSE);
CREATE POLICY confirmations_delete ON public.issue_confirmations FOR DELETE TO authenticated
  USING (user_id = auth.uid() OR app.is_campus_admin(campus_id));

-- 12. Issue Comments
CREATE POLICY comments_select ON public.issue_comments FOR SELECT TO authenticated
  USING (
    app.is_campus_member(campus_id)
    AND (
      is_internal = FALSE
      OR app.is_campus_admin(campus_id)
      OR app.is_assigned_technician(issue_id)
    )
  );
CREATE POLICY comments_insert ON public.issue_comments FOR INSERT TO authenticated
  WITH CHECK (
    app.is_campus_member(campus_id)
    AND author_id = auth.uid()
    AND (is_internal = FALSE OR app.is_campus_staff(campus_id))
  );
CREATE POLICY comments_update ON public.issue_comments FOR UPDATE TO authenticated
  USING (author_id = auth.uid()) WITH CHECK (author_id = auth.uid());
CREATE POLICY comments_delete ON public.issue_comments FOR DELETE TO authenticated
  USING (app.is_campus_admin(campus_id));

-- 13. Work Orders
CREATE POLICY work_orders_select ON public.work_orders FOR SELECT TO authenticated
  USING (
    app.is_campus_admin(campus_id)
    OR technician_id = auth.uid()
    OR EXISTS (SELECT 1 FROM public.issues i WHERE i.id = issue_id AND i.reporter_id = auth.uid())
  );
CREATE POLICY work_orders_insert ON public.work_orders FOR INSERT TO authenticated
  WITH CHECK (app.is_campus_admin(campus_id));
CREATE POLICY work_orders_update ON public.work_orders FOR UPDATE TO authenticated
  USING (app.is_campus_admin(campus_id) OR technician_id = auth.uid())
  WITH CHECK (app.is_campus_admin(campus_id) OR technician_id = auth.uid());
CREATE POLICY work_orders_delete ON public.work_orders FOR DELETE TO authenticated
  USING (FALSE);

-- 14. Issue Status History (Immutable; append-only for authorized actors)
CREATE POLICY history_select ON public.issue_status_history FOR SELECT TO authenticated
  USING (
    app.is_campus_member(campus_id)
    AND EXISTS (
      SELECT 1 FROM public.issues i
      WHERE i.id = issue_id
        AND (
          i.reporter_id = auth.uid()
          OR app.is_campus_admin(campus_id)
          OR app.is_assigned_technician(i.id)
          OR i.is_privacy_restricted = FALSE
        )
    )
  );
CREATE POLICY history_insert ON public.issue_status_history FOR INSERT TO authenticated
  WITH CHECK (app.is_campus_member(campus_id) AND actor_id = auth.uid());
CREATE POLICY history_update ON public.issue_status_history FOR UPDATE TO authenticated
  USING (FALSE);
CREATE POLICY history_delete ON public.issue_status_history FOR DELETE TO authenticated
  USING (FALSE);

-- 15. Repair Evidence
CREATE POLICY evidence_select ON public.repair_evidence FOR SELECT TO authenticated
  USING (
    app.is_campus_admin(campus_id)
    OR uploaded_by = auth.uid()
    OR EXISTS (SELECT 1 FROM public.issues i WHERE i.id = issue_id AND i.reporter_id = auth.uid())
  );
CREATE POLICY evidence_insert ON public.repair_evidence FOR INSERT TO authenticated
  WITH CHECK (
    app.is_campus_member(campus_id)
    AND uploaded_by = auth.uid()
    AND (app.is_campus_admin(campus_id) OR app.is_assigned_technician(issue_id))
  );
CREATE POLICY evidence_update ON public.repair_evidence FOR UPDATE TO authenticated
  USING (FALSE);
CREATE POLICY evidence_delete ON public.repair_evidence FOR DELETE TO authenticated
  USING (app.is_campus_admin(campus_id));

-- 16. Resolution Feedback
CREATE POLICY feedback_select ON public.resolution_feedback FOR SELECT TO authenticated
  USING (
    reporter_id = auth.uid()
    OR app.is_campus_admin(campus_id)
    OR app.is_assigned_technician(issue_id)
  );
CREATE POLICY feedback_insert ON public.resolution_feedback FOR INSERT TO authenticated
  WITH CHECK (
    app.is_campus_member(campus_id)
    AND reporter_id = auth.uid()
    AND EXISTS (SELECT 1 FROM public.issues i WHERE i.id = issue_id AND i.reporter_id = auth.uid())
  );
CREATE POLICY feedback_update ON public.resolution_feedback FOR UPDATE TO authenticated
  USING (FALSE);
CREATE POLICY feedback_delete ON public.resolution_feedback FOR DELETE TO authenticated
  USING (FALSE);

-- 17. Notifications
CREATE POLICY notifications_select ON public.notifications FOR SELECT TO authenticated
  USING (user_id = auth.uid());
CREATE POLICY notifications_insert ON public.notifications FOR INSERT TO authenticated
  WITH CHECK (app.is_campus_admin(campus_id) OR user_id = auth.uid());
CREATE POLICY notifications_update ON public.notifications FOR UPDATE TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY notifications_delete ON public.notifications FOR DELETE TO authenticated
  USING (user_id = auth.uid());

-- 18. User Preferences
CREATE POLICY preferences_select ON public.user_preferences FOR SELECT TO authenticated
  USING (user_id = auth.uid());
CREATE POLICY preferences_insert ON public.user_preferences FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());
CREATE POLICY preferences_update ON public.user_preferences FOR UPDATE TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY preferences_delete ON public.user_preferences FOR DELETE TO authenticated
  USING (FALSE);

-- 19. Announcements
CREATE POLICY announcements_select ON public.announcements FOR SELECT TO authenticated
  USING (
    app.is_campus_member(campus_id)
    AND (is_published = TRUE OR app.is_campus_admin(campus_id))
  );
CREATE POLICY announcements_insert ON public.announcements FOR INSERT TO authenticated
  WITH CHECK (app.is_campus_admin(campus_id) AND author_id = auth.uid());
CREATE POLICY announcements_update ON public.announcements FOR UPDATE TO authenticated
  USING (app.is_campus_admin(campus_id)) WITH CHECK (app.is_campus_admin(campus_id));
CREATE POLICY announcements_delete ON public.announcements FOR DELETE TO authenticated
  USING (app.is_campus_admin(campus_id));

-- 20. Maintenance Rules
CREATE POLICY rules_select ON public.maintenance_rules FOR SELECT TO authenticated
  USING (app.is_campus_member(campus_id));
CREATE POLICY rules_insert ON public.maintenance_rules FOR INSERT TO authenticated
  WITH CHECK (app.is_campus_admin(campus_id));
CREATE POLICY rules_update ON public.maintenance_rules FOR UPDATE TO authenticated
  USING (app.is_campus_admin(campus_id)) WITH CHECK (app.is_campus_admin(campus_id));
CREATE POLICY rules_delete ON public.maintenance_rules FOR DELETE TO authenticated
  USING (FALSE);

-- 21. Audit Logs (Read-only for campus admins; append-only for authenticated events)
CREATE POLICY audit_logs_select ON public.audit_logs FOR SELECT TO authenticated
  USING (campus_id IS NOT NULL AND app.is_campus_admin(campus_id));
CREATE POLICY audit_logs_insert ON public.audit_logs FOR INSERT TO authenticated
  WITH CHECK (actor_id = auth.uid());
CREATE POLICY audit_logs_update ON public.audit_logs FOR UPDATE TO authenticated
  USING (FALSE);
CREATE POLICY audit_logs_delete ON public.audit_logs FOR DELETE TO authenticated
  USING (FALSE);
