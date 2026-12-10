BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';

ALTER TABLE public.campus_directory_events
  DROP CONSTRAINT campus_directory_events_action_check,
  ADD CONSTRAINT campus_directory_events_action_check
    CHECK (action IN ('CLASS_CREATED', 'CLASS_RENAMED', 'STUDENT_SAVED', 'STUDENT_ARCHIVED',
      'STUDENT_RESTORED', 'STAFF_SAVED', 'GUARDIAN_LINKED', 'GUARDIAN_CONTACT_SAVED', 'CAMPUS_CREATED'));
COMMIT;
