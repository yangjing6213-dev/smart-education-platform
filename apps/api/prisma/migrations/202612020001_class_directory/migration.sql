SET lock_timeout = '5s';
SET statement_timeout = '30s';
-- Keep class_ref immutable: historical records and assignments keep the original scope key.
ALTER TABLE campus_classes ADD COLUMN display_name varchar(80);
ALTER TABLE campus_classes ADD CONSTRAINT campus_classes_display_name_check CHECK (display_name IS NULL OR (length(trim(display_name)) > 0 AND display_name = trim(display_name)));
CREATE UNIQUE INDEX campus_classes_display_name_unique ON campus_classes(tenant_id,campus_id,(COALESCE(display_name,class_ref)));
ALTER TABLE campus_directory_events DROP CONSTRAINT campus_directory_events_action_check;
ALTER TABLE campus_directory_events ADD CONSTRAINT campus_directory_events_action_check CHECK(action IN ('CLASS_CREATED','CLASS_RENAMED','STUDENT_SAVED','STUDENT_ARCHIVED','STUDENT_RESTORED','STAFF_SAVED','GUARDIAN_LINKED','GUARDIAN_CONTACT_SAVED'));
