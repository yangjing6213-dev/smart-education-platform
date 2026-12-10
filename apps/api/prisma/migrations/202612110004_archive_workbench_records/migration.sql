BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';

ALTER TABLE public.campus_directory_events
  DROP CONSTRAINT campus_directory_events_action_check,
  ADD CONSTRAINT campus_directory_events_action_check
    CHECK (action IN ('CLASS_CREATED', 'CLASS_RENAMED', 'CLASS_ARCHIVED', 'STUDENT_SAVED',
      'STUDENT_ARCHIVED', 'STUDENT_RESTORED', 'STAFF_SAVED', 'GUARDIAN_LINKED',
      'GUARDIAN_CONTACT_SAVED', 'CAMPUS_CREATED'));

ALTER TABLE public.staff_credentials
  ADD COLUMN voided_at timestamptz,
  DROP CONSTRAINT staff_credentials_tenant_id_campus_id_staff_membership_id_c_key;
CREATE UNIQUE INDEX staff_credentials_active_category_key
  ON public.staff_credentials(tenant_id,campus_id,staff_membership_id,category) WHERE voided_at IS NULL;

ALTER TABLE public.staff_credential_events
  DROP CONSTRAINT staff_credential_events_check,
  ADD CONSTRAINT staff_credential_events_action_version_check
    CHECK ((version=1 AND action='CREATED') OR (version>1 AND action IN ('UPDATED','VOIDED')));

ALTER TABLE public.campus_point_options ADD COLUMN archived_at timestamptz,
  ADD CONSTRAINT campus_point_archived_inactive CHECK (archived_at IS NULL OR NOT active);

COMMIT;
