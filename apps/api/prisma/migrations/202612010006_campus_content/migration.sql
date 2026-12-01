-- A1.652: additive campus media, real content references and publication snapshots.
-- Local synthetic migrations only until the exact remote proposal is approved.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';

CREATE TABLE campus_media_assets (
 tenant_id uuid NOT NULL, campus_id uuid NOT NULL, id uuid NOT NULL,
 title varchar(120) NOT NULL CHECK (length(trim(title)) > 0),
 mime varchar(32) NOT NULL CHECK (mime IN ('image/png','image/jpeg','image/webp','application/pdf')),
 size_bytes integer NOT NULL CHECK (size_bytes BETWEEN 1 AND 5242880),
 checksum varchar(64) NOT NULL CHECK (checksum ~ '^[a-f0-9]{64}$'),
 encrypted_payload bytea NOT NULL,
 state varchar(16) NOT NULL DEFAULT 'PENDING' CHECK (state IN ('PENDING','AVAILABLE','ARCHIVED','REVOKED','DELETED')),
 version integer NOT NULL DEFAULT 1 CHECK (version > 0), expires_on date,
 uploaded_by_membership_id uuid NOT NULL, confirmed_by_membership_id uuid, confirmed_at timestamptz,
 public_approved boolean NOT NULL DEFAULT false,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY (tenant_id,campus_id,id),
 UNIQUE (tenant_id,campus_id,checksum),
 CHECK (octet_length(encrypted_payload)=size_bytes+29 AND get_byte(encrypted_payload,0)=1),
 CHECK (NOT public_approved OR mime <> 'application/pdf'),
 CHECK ((confirmed_by_membership_id IS NULL) = (confirmed_at IS NULL)),
 CHECK (state <> 'PENDING' OR (confirmed_by_membership_id IS NULL AND NOT public_approved)),
 CHECK (state <> 'AVAILABLE' OR (confirmed_by_membership_id IS NOT NULL AND (mime='application/pdf' OR public_approved))),
 FOREIGN KEY (tenant_id,campus_id) REFERENCES campuses(tenant_id,id) ON DELETE RESTRICT,
 FOREIGN KEY (tenant_id,uploaded_by_membership_id,campus_id) REFERENCES membership_campuses(tenant_id,membership_id,campus_id) ON DELETE RESTRICT,
 FOREIGN KEY (tenant_id,confirmed_by_membership_id,campus_id) REFERENCES membership_campuses(tenant_id,membership_id,campus_id) ON DELETE RESTRICT
);
CREATE INDEX campus_media_scope_state_idx ON campus_media_assets(tenant_id,campus_id,state,updated_at DESC);

CREATE TABLE campus_activities (
 tenant_id uuid NOT NULL, campus_id uuid NOT NULL, id uuid NOT NULL,
 status varchar(16) NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT','PUBLISHED','UNPUBLISHED')),
 version integer NOT NULL DEFAULT 1 CHECK (version>0),
 draft_json jsonb NOT NULL CHECK (jsonb_typeof(draft_json)='object'),
 published_json jsonb, published_version integer NOT NULL DEFAULT 0,
 published_at timestamptz, updated_by_membership_id uuid NOT NULL,
 updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY (tenant_id,campus_id,id),
 CHECK (published_version>=0 AND published_version<=version),
 CHECK ((published_version=0 AND published_json IS NULL AND published_at IS NULL) OR (published_version>0 AND published_json IS NOT NULL AND jsonb_typeof(published_json)='object' AND published_at IS NOT NULL)),
 CHECK (published_json IS NULL OR NOT (published_json ? 'privateNotes')),
 CHECK (status <> 'PUBLISHED' OR published_version>0),
 FOREIGN KEY (tenant_id,campus_id) REFERENCES campuses(tenant_id,id) ON DELETE RESTRICT,
 FOREIGN KEY (tenant_id,updated_by_membership_id,campus_id) REFERENCES membership_campuses(tenant_id,membership_id,campus_id) ON DELETE RESTRICT
);
CREATE INDEX campus_activity_scope_status_idx ON campus_activities(tenant_id,campus_id,status,updated_at DESC);

-- Existing photo bytes remain untouched. New media links are optional and campus-scoped.
ALTER TABLE web_teacher_profiles ADD COLUMN photo_asset_id uuid;
ALTER TABLE web_teacher_profiles ADD CONSTRAINT web_teacher_photo_asset_scope_fk
 FOREIGN KEY (tenant_id,campus_id,photo_asset_id) REFERENCES campus_media_assets(tenant_id,campus_id,id) ON DELETE RESTRICT;

CREATE TABLE campus_media_references (
 tenant_id uuid NOT NULL, campus_id uuid NOT NULL, id uuid NOT NULL,
 asset_id uuid NOT NULL,
 kind varchar(16) NOT NULL CHECK (kind IN ('ACTIVITY','TEACHER_INTRO','FAMILY_GUIDE')),
 usage varchar(10) NOT NULL CHECK (usage IN ('DRAFT','PUBLISHED')),
 activity_id uuid, teacher_id uuid, library_id uuid,
 PRIMARY KEY (tenant_id,campus_id,id),
 CHECK ((kind='ACTIVITY' AND activity_id IS NOT NULL AND teacher_id IS NULL AND library_id IS NULL)
     OR (kind='TEACHER_INTRO' AND teacher_id IS NOT NULL AND activity_id IS NULL AND library_id IS NULL)
     OR (kind='FAMILY_GUIDE' AND library_id IS NOT NULL AND activity_id IS NULL AND teacher_id IS NULL)),
 FOREIGN KEY (tenant_id,campus_id,asset_id) REFERENCES campus_media_assets(tenant_id,campus_id,id) ON DELETE RESTRICT,
 FOREIGN KEY (tenant_id,campus_id,activity_id) REFERENCES campus_activities(tenant_id,campus_id,id) ON DELETE RESTRICT,
 FOREIGN KEY (tenant_id,campus_id,teacher_id) REFERENCES web_teacher_profiles(tenant_id,campus_id,id) ON DELETE RESTRICT,
 FOREIGN KEY (tenant_id,campus_id,library_id) REFERENCES staff_library_items(tenant_id,campus_id,id) ON DELETE RESTRICT
);
CREATE UNIQUE INDEX campus_media_activity_ref_key ON campus_media_references(tenant_id,campus_id,asset_id,activity_id,usage) WHERE activity_id IS NOT NULL;
CREATE UNIQUE INDEX campus_media_teacher_ref_key ON campus_media_references(tenant_id,campus_id,asset_id,teacher_id,usage) WHERE teacher_id IS NOT NULL;
CREATE UNIQUE INDEX campus_media_library_ref_key ON campus_media_references(tenant_id,campus_id,asset_id,library_id,usage) WHERE library_id IS NOT NULL;
CREATE INDEX campus_media_ref_asset_idx ON campus_media_references(tenant_id,campus_id,asset_id);

CREATE FUNCTION guard_campus_media_reference() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE asset campus_media_assets%ROWTYPE;
BEGIN
 SELECT * INTO asset FROM campus_media_assets
 WHERE tenant_id=NEW.tenant_id AND campus_id=NEW.campus_id AND id=NEW.asset_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'media reference scope is invalid' USING ERRCODE='23503'; END IF;
 IF NEW.kind<>'FAMILY_GUIDE' AND asset.mime='application/pdf' THEN
  RAISE EXCEPTION 'public media must be an image' USING ERRCODE='23514';
 END IF;
 IF NEW.kind='TEACHER_INTRO' AND asset.mime<>'image/png' THEN
  RAISE EXCEPTION 'teacher photo format is invalid' USING ERRCODE='23514';
 END IF;
 IF NEW.usage='PUBLISHED' AND (asset.state<>'AVAILABLE'
    OR (asset.expires_on IS NOT NULL AND asset.expires_on<(CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Shanghai')::date)
    OR (NEW.kind<>'FAMILY_GUIDE' AND NOT asset.public_approved)) THEN
  RAISE EXCEPTION 'media is not approved for this publication' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER campus_media_reference_guard BEFORE INSERT OR UPDATE ON campus_media_references
 FOR EACH ROW EXECUTE FUNCTION guard_campus_media_reference();

CREATE FUNCTION guard_campus_media_state() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.tenant_id<>OLD.tenant_id OR NEW.campus_id<>OLD.campus_id OR NEW.id<>OLD.id
    OR NEW.mime<>OLD.mime OR NEW.size_bytes<>OLD.size_bytes OR NEW.checksum<>OLD.checksum
    OR NEW.encrypted_payload<>OLD.encrypted_payload OR NEW.uploaded_by_membership_id<>OLD.uploaded_by_membership_id THEN
  RAISE EXCEPTION 'stored media content is immutable' USING ERRCODE='23514';
 END IF;
 IF NEW.version<>OLD.version+1 THEN
  RAISE EXCEPTION 'media version must advance once' USING ERRCODE='23514';
 END IF;
 IF NEW.state IN ('ARCHIVED','DELETED') AND (EXISTS(
    SELECT 1 FROM campus_media_references r WHERE r.tenant_id=NEW.tenant_id AND r.campus_id=NEW.campus_id AND r.asset_id=NEW.id)
    OR EXISTS(SELECT 1 FROM web_teacher_profiles t WHERE t.tenant_id=NEW.tenant_id AND t.campus_id=NEW.campus_id AND t.photo_asset_id=NEW.id)) THEN
  RAISE EXCEPTION 'media still has references' USING ERRCODE='23514';
 END IF;
 IF EXISTS(SELECT 1 FROM campus_media_references r WHERE r.tenant_id=NEW.tenant_id AND r.campus_id=NEW.campus_id AND r.asset_id=NEW.id AND r.usage='PUBLISHED'
    AND (NEW.state<>'AVAILABLE' OR (NEW.expires_on IS NOT NULL AND NEW.expires_on<(CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Shanghai')::date)
         OR (r.kind<>'FAMILY_GUIDE' AND NOT NEW.public_approved)))
    OR EXISTS(SELECT 1 FROM web_teacher_profiles t WHERE t.tenant_id=NEW.tenant_id AND t.campus_id=NEW.campus_id AND t.photo_asset_id=NEW.id AND t.status='PUBLISHED'
    AND (NEW.state<>'AVAILABLE' OR NOT NEW.public_approved OR (NEW.expires_on IS NOT NULL AND NEW.expires_on<(CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Shanghai')::date))) THEN
  RAISE EXCEPTION 'published references must be withdrawn first' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER campus_media_state_guard BEFORE UPDATE ON campus_media_assets
 FOR EACH ROW EXECUTE FUNCTION guard_campus_media_state();

CREATE FUNCTION guard_teacher_photo_asset() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE asset campus_media_assets%ROWTYPE;
BEGIN
 IF NEW.photo_asset_id IS NULL THEN RETURN NEW; END IF;
 SELECT * INTO asset FROM campus_media_assets
 WHERE tenant_id=NEW.tenant_id AND campus_id=NEW.campus_id AND id=NEW.photo_asset_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'photo scope is invalid' USING ERRCODE='23503'; END IF;
 IF asset.mime<>'image/png' THEN RAISE EXCEPTION 'photo format is invalid' USING ERRCODE='23514'; END IF;
 IF NEW.status='PUBLISHED' AND (asset.state<>'AVAILABLE' OR NOT asset.public_approved
    OR (asset.expires_on IS NOT NULL AND asset.expires_on<(CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Shanghai')::date)) THEN
  RAISE EXCEPTION 'photo is not approved for publication' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER web_teacher_photo_asset_guard BEFORE INSERT OR UPDATE OF photo_asset_id,status ON web_teacher_profiles
 FOR EACH ROW EXECUTE FUNCTION guard_teacher_photo_asset();

CREATE TABLE campus_content_events (
 tenant_id uuid NOT NULL, campus_id uuid NOT NULL, id uuid NOT NULL,
 kind varchar(8) NOT NULL CHECK (kind IN ('MEDIA','ACTIVITY','LIBRARY')),
 asset_id uuid, activity_id uuid, library_id uuid,
 actor_membership_id uuid NOT NULL, record_version integer NOT NULL CHECK (record_version>0),
 action varchar(32) NOT NULL CHECK (action IN ('UPLOADED','APPROVED','ARCHIVED','REVOKED','SOFT_DELETED','RESTORED','REFERENCE_CHANGED','FILE_READ','CREATED','EDITED','PUBLISHED','UNPUBLISHED','ATTACHMENT_LINKED','ATTACHMENT_UNLINKED')),
 public_snapshot jsonb, occurred_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY (tenant_id,campus_id,id),
 CHECK ((kind='MEDIA' AND asset_id IS NOT NULL AND activity_id IS NULL AND library_id IS NULL)
     OR (kind='ACTIVITY' AND activity_id IS NOT NULL AND asset_id IS NULL AND library_id IS NULL)
     OR (kind='LIBRARY' AND library_id IS NOT NULL AND asset_id IS NULL AND activity_id IS NULL)),
 CHECK (public_snapshot IS NULL OR (kind='ACTIVITY' AND action='PUBLISHED'
    AND jsonb_typeof(public_snapshot)='object' AND NOT (public_snapshot ? 'privateNotes')
    AND octet_length(public_snapshot::text)<=65536)),
 FOREIGN KEY (tenant_id,campus_id,asset_id) REFERENCES campus_media_assets(tenant_id,campus_id,id) ON DELETE RESTRICT,
 FOREIGN KEY (tenant_id,campus_id,activity_id) REFERENCES campus_activities(tenant_id,campus_id,id) ON DELETE RESTRICT,
 FOREIGN KEY (tenant_id,campus_id,library_id) REFERENCES staff_library_items(tenant_id,campus_id,id) ON DELETE RESTRICT,
 FOREIGN KEY (tenant_id,actor_membership_id,campus_id) REFERENCES membership_campuses(tenant_id,membership_id,campus_id) ON DELETE RESTRICT
);
CREATE INDEX campus_content_events_scope_time_idx ON campus_content_events(tenant_id,campus_id,occurred_at DESC,id);
CREATE FUNCTION prevent_campus_content_event_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'content events are append-only' USING ERRCODE='42501'; END $$;
CREATE TRIGGER campus_content_events_append_only BEFORE UPDATE OR DELETE OR TRUNCATE ON campus_content_events
 FOR EACH STATEMENT EXECUTE FUNCTION prevent_campus_content_event_mutation();
COMMIT;
