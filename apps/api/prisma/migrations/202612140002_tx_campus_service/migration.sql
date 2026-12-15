-- Optional facts follow the existing campus introduction revision and publication lifecycle.
ALTER TABLE campus_introduction_revisions ADD COLUMN service_info jsonb
  CHECK (service_info IS NULL OR jsonb_typeof(service_info) = 'object');
CREATE INDEX learning_contact_receipts
  ON learning_contact_completions(tenant_id, campus_id, relationship_id, completed_at DESC, intent_id DESC);
