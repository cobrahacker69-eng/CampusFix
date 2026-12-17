-- 0005_storage_buckets_and_policies.sql
-- Creates private storage buckets and strict RLS policies for attachments, repair evidence, and avatars.

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('issue-attachments', 'issue-attachments', FALSE, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp']),
  ('repair-evidence', 'repair-evidence', FALSE, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp']),
  ('profile-avatars', 'profile-avatars', FALSE, 2097152, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Profile Avatars: Users manage objects under `<user_id>/...`; campus staff/admins can read within campus
CREATE POLICY avatar_storage_select ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'profile-avatars'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR EXISTS (
        SELECT 1 FROM public.campus_memberships cm
        WHERE cm.user_id = auth.uid()
          AND cm.is_active = TRUE
          AND cm.role IN ('ADMINISTRATOR', 'TECHNICIAN')
      )
    )
  );

CREATE POLICY avatar_storage_insert ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'profile-avatars'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY avatar_storage_delete ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'profile-avatars'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

-- Issue Attachments: Upload under `<user_id>/...`; read only if corresponding metadata row is authorized
CREATE POLICY issue_attachment_storage_select ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'issue-attachments'
    AND EXISTS (
      SELECT 1 FROM public.issue_attachments ia
      WHERE ia.storage_path = name
        AND (
          ia.uploaded_by = auth.uid()
          OR app.is_campus_admin(ia.campus_id)
          OR app.is_assigned_technician(ia.issue_id)
        )
    )
  );

CREATE POLICY issue_attachment_storage_insert ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'issue-attachments'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

-- Repair Evidence: Upload under `<user_id>/...`; read by uploader, reporter, or campus admin
CREATE POLICY repair_evidence_storage_select ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'repair-evidence'
    AND EXISTS (
      SELECT 1 FROM public.repair_evidence re
      JOIN public.issues i ON i.id = re.issue_id
      WHERE re.storage_path = name
        AND (
          re.uploaded_by = auth.uid()
          OR i.reporter_id = auth.uid()
          OR app.is_campus_admin(re.campus_id)
        )
    )
  );

CREATE POLICY repair_evidence_storage_insert ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'repair-evidence'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );
