-- NULL represents a campus-wide request. The existing composite class FK
-- continues to enforce real class assignments for every non-null class.
SET lock_timeout = '5s';
SET statement_timeout = '30s';
DO $supply_options$
BEGIN
  ALTER TABLE supply_requests
    ALTER COLUMN class_ref DROP NOT NULL,
    ADD COLUMN custom_purpose varchar(40),
    ADD CONSTRAINT supply_requests_custom_purpose_check CHECK (
      custom_purpose IS NULL OR (
        char_length(custom_purpose) > 0 AND custom_purpose = btrim(custom_purpose)
        AND custom_purpose !~ '[[:cntrl:]]'
        AND custom_purpose NOT IN ('班级活动','日常运营','应急储备')
      )
    );
  DROP INDEX supply_requests_active_duplicate;
  CREATE UNIQUE INDEX supply_requests_active_duplicate ON supply_requests
    (tenant_id,campus_id,class_ref,created_by_membership_id,catalog,purpose,
     lower(coalesce(custom_name,'')),lower(coalesce(custom_purpose,'')))
    NULLS NOT DISTINCT WHERE status IN ('DRAFT','SUBMITTED','RETURNED','READY');
END;
$supply_options$;
