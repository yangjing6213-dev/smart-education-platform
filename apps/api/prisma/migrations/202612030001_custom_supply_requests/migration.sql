-- Add a separate custom item name; existing fixed-choice rows remain unchanged.
SET lock_timeout = '5s';
SET statement_timeout = '30s';
-- One atomic statement with no transaction COMMIT: safe both in Prisma deploy
-- and inside the existing release receiver's enclosing transaction.
DO $custom_supply$
BEGIN
ALTER TABLE supply_requests ADD COLUMN custom_name varchar(80);
ALTER TABLE supply_requests DROP CONSTRAINT supply_requests_catalog_check;
ALTER TABLE supply_requests ADD CONSTRAINT supply_requests_catalog_check
 CHECK (catalog IN ('STATIONERY_SET','ART_ACTIVITY_SET','CLEANING_SET','FIRST_AID_SET','CUSTOM'));
ALTER TABLE supply_requests ADD CONSTRAINT supply_requests_custom_name_check CHECK (
 (catalog='CUSTOM' AND custom_name IS NOT NULL AND char_length(custom_name) BETWEEN 1 AND 80
  AND custom_name=btrim(custom_name) AND custom_name !~ '[[:cntrl:]]' AND custom_name !~ U&'[\007F-\009F]')
 OR (catalog<>'CUSTOM' AND custom_name IS NULL)
);
DROP INDEX supply_requests_active_duplicate;
CREATE UNIQUE INDEX supply_requests_active_duplicate
 ON supply_requests(tenant_id,campus_id,class_ref,created_by_membership_id,catalog,purpose,lower(coalesce(custom_name,'')))
 WHERE status IN ('DRAFT','SUBMITTED','RETURNED','READY');
END;
$custom_supply$;
