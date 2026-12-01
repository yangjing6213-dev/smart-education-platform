BEGIN;
CREATE TABLE campus_home_galleries (
 tenant_id uuid NOT NULL, campus_id uuid NOT NULL, id uuid NOT NULL,
 version integer NOT NULL DEFAULT 1 CHECK(version>0),
 status varchar(12) NOT NULL DEFAULT 'DRAFT' CHECK(status IN ('DRAFT','PUBLISHED','UNPUBLISHED')),
 draft_json jsonb NOT NULL CHECK(jsonb_typeof(draft_json)='object' AND octet_length(draft_json::text)<=16384),
 published_json jsonb CHECK(published_json IS NULL OR (jsonb_typeof(published_json)='array' AND octet_length(published_json::text)<=16384)),
 published_version integer NOT NULL DEFAULT 0 CHECK(published_version>=0 AND published_version<=version),
 updated_by_membership_id uuid NOT NULL, updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(tenant_id,campus_id), UNIQUE(tenant_id,campus_id,id),
 FOREIGN KEY(tenant_id,campus_id) REFERENCES campuses(tenant_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(tenant_id,updated_by_membership_id,campus_id) REFERENCES membership_campuses(tenant_id,membership_id,campus_id) ON DELETE RESTRICT,
 CHECK(status<>'PUBLISHED' OR (published_version>0 AND jsonb_array_length(published_json)>0))
);
ALTER TABLE campus_media_references ADD COLUMN gallery_id uuid;
ALTER TABLE campus_media_references DROP CONSTRAINT campus_media_references_kind_check;
ALTER TABLE campus_media_references DROP CONSTRAINT campus_media_references_check;
ALTER TABLE campus_media_references ADD CONSTRAINT campus_media_reference_kind_v2 CHECK(kind IN ('ACTIVITY','TEACHER_INTRO','FAMILY_GUIDE','CAROUSEL'));
ALTER TABLE campus_media_references ADD CONSTRAINT campus_media_reference_subject_v2 CHECK(
 (kind='ACTIVITY' AND activity_id IS NOT NULL AND teacher_id IS NULL AND library_id IS NULL AND gallery_id IS NULL)
 OR(kind='TEACHER_INTRO' AND teacher_id IS NOT NULL AND activity_id IS NULL AND library_id IS NULL AND gallery_id IS NULL)
 OR(kind='FAMILY_GUIDE' AND library_id IS NOT NULL AND activity_id IS NULL AND teacher_id IS NULL AND gallery_id IS NULL)
 OR(kind='CAROUSEL' AND gallery_id IS NOT NULL AND activity_id IS NULL AND teacher_id IS NULL AND library_id IS NULL));
ALTER TABLE campus_media_references ADD CONSTRAINT campus_gallery_media_fk FOREIGN KEY(tenant_id,campus_id,gallery_id) REFERENCES campus_home_galleries(tenant_id,campus_id,id) ON DELETE RESTRICT;
CREATE UNIQUE INDEX campus_gallery_media_usage_key ON campus_media_references(tenant_id,campus_id,gallery_id,asset_id,usage) WHERE gallery_id IS NOT NULL;

ALTER TABLE campus_content_events ADD COLUMN gallery_id uuid;
ALTER TABLE campus_content_events ADD COLUMN subject_id uuid GENERATED ALWAYS AS (coalesce(asset_id,activity_id,library_id,gallery_id)) STORED;
ALTER TABLE campus_content_events DROP CONSTRAINT campus_content_events_kind_check;
ALTER TABLE campus_content_events DROP CONSTRAINT campus_content_events_check;
ALTER TABLE campus_content_events DROP CONSTRAINT campus_content_events_check1;
ALTER TABLE campus_content_events ADD CONSTRAINT campus_content_event_kind_v2 CHECK(kind IN ('MEDIA','ACTIVITY','LIBRARY','CAROUSEL'));
ALTER TABLE campus_content_events ADD CONSTRAINT campus_content_event_subject_v2 CHECK(
 (kind='MEDIA' AND asset_id IS NOT NULL AND activity_id IS NULL AND library_id IS NULL AND gallery_id IS NULL)
 OR(kind='ACTIVITY' AND activity_id IS NOT NULL AND asset_id IS NULL AND library_id IS NULL AND gallery_id IS NULL)
 OR(kind='LIBRARY' AND library_id IS NOT NULL AND asset_id IS NULL AND activity_id IS NULL AND gallery_id IS NULL)
 OR(kind='CAROUSEL' AND gallery_id IS NOT NULL AND asset_id IS NULL AND activity_id IS NULL AND library_id IS NULL));
ALTER TABLE campus_content_events ADD CONSTRAINT campus_content_event_snapshot_v2 CHECK(public_snapshot IS NULL OR
 (kind IN ('ACTIVITY','CAROUSEL') AND action='PUBLISHED' AND jsonb_typeof(public_snapshot)='object' AND NOT(public_snapshot?'privateNotes') AND octet_length(public_snapshot::text)<=65536));
ALTER TABLE campus_content_events ADD CONSTRAINT campus_gallery_event_fk FOREIGN KEY(tenant_id,campus_id,gallery_id) REFERENCES campus_home_galleries(tenant_id,campus_id,id) ON DELETE RESTRICT;

CREATE FUNCTION sync_teacher_media_references() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 DELETE FROM campus_media_references WHERE tenant_id=NEW.tenant_id AND campus_id=NEW.campus_id AND teacher_id=NEW.id;
 IF NEW.photo_asset_id IS NOT NULL THEN
  INSERT INTO campus_media_references(tenant_id,campus_id,id,asset_id,kind,usage,teacher_id)
   VALUES(NEW.tenant_id,NEW.campus_id,gen_random_uuid(),NEW.photo_asset_id,'TEACHER_INTRO','DRAFT',NEW.id);
  IF NEW.status='PUBLISHED' THEN
   INSERT INTO campus_media_references(tenant_id,campus_id,id,asset_id,kind,usage,teacher_id)
    VALUES(NEW.tenant_id,NEW.campus_id,gen_random_uuid(),NEW.photo_asset_id,'TEACHER_INTRO','PUBLISHED',NEW.id);
  END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER teacher_media_reference_sync AFTER INSERT OR UPDATE OF photo_asset_id,status ON web_teacher_profiles
 FOR EACH ROW EXECUTE FUNCTION sync_teacher_media_references();

CREATE FUNCTION sync_library_media_publication() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.status<>'PUBLISHED' THEN
  DELETE FROM campus_media_references WHERE tenant_id=NEW.tenant_id AND campus_id=NEW.campus_id AND library_id=NEW.id AND usage='PUBLISHED';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER library_media_publication_sync AFTER UPDATE OF status ON staff_library_items
 FOR EACH ROW EXECUTE FUNCTION sync_library_media_publication();
COMMIT;
