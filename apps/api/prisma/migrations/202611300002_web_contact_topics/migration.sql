BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';
ALTER TABLE public.web_contact_inbox
  DROP CONSTRAINT web_contact_inbox_topic_check,
  ADD CONSTRAINT web_contact_inbox_topic_check
    CHECK (topic IN ('care', 'team', 'routine', 'fees', 'manage', 'educate', 'other'));
COMMIT;
