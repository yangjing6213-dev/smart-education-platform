-- The application reads these tables with tenant- and campus-scoped Prisma SQL.
SET lock_timeout = '5s';
SET statement_timeout = '30s';

CREATE TABLE growth_trail_notes (
  tenant_id uuid NOT NULL, campus_id uuid NOT NULL, id uuid NOT NULL,
  class_ref varchar(80) NOT NULL CHECK (length(trim(class_ref)) > 0),
  author_id uuid NOT NULL, day date NOT NULL,
  content jsonb NOT NULL CHECK (jsonb_typeof(content)='array' AND jsonb_array_length(content)>0),
  excerpt text NOT NULL, media_count integer NOT NULL CHECK (media_count>=0),
  version integer NOT NULL DEFAULT 1 CHECK (version>0),
  published_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (tenant_id,campus_id,id),
  FOREIGN KEY (tenant_id,campus_id) REFERENCES campuses(tenant_id,id),
  FOREIGN KEY (tenant_id,author_id) REFERENCES memberships(tenant_id,id)
);
CREATE INDEX growth_trail_by_class ON growth_trail_notes(tenant_id,campus_id,class_ref,day DESC,published_at DESC,id);

-- Snapshot the approved relationships. A future enrolment never grants access to old photos.
CREATE TABLE growth_trail_audience (
  tenant_id uuid NOT NULL, campus_id uuid NOT NULL, note_id uuid NOT NULL, relationship_id uuid NOT NULL,
  PRIMARY KEY (tenant_id,campus_id,note_id,relationship_id),
  FOREIGN KEY (tenant_id,campus_id,note_id) REFERENCES growth_trail_notes ON DELETE CASCADE,
  FOREIGN KEY (tenant_id,campus_id,relationship_id) REFERENCES guardian_relationships ON DELETE CASCADE
);
CREATE INDEX growth_trail_by_family ON growth_trail_audience(tenant_id,campus_id,relationship_id,note_id);

CREATE TABLE growth_trail_comments (
  tenant_id uuid NOT NULL, campus_id uuid NOT NULL, note_id uuid NOT NULL,
  id uuid NOT NULL, reply_to uuid, author_id uuid NOT NULL, is_staff boolean NOT NULL,
  body text CHECK (body IS NULL OR length(trim(body)) BETWEEN 1 AND 2000),
  version integer NOT NULL DEFAULT 1 CHECK (version>0),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (tenant_id,campus_id,note_id,id),
  CHECK (id<>note_id AND id IS DISTINCT FROM reply_to),
  FOREIGN KEY (tenant_id,campus_id,note_id) REFERENCES growth_trail_notes ON DELETE CASCADE,
  FOREIGN KEY (tenant_id,campus_id,note_id,reply_to) REFERENCES growth_trail_comments ON DELETE CASCADE,
  FOREIGN KEY (tenant_id,author_id) REFERENCES memberships(tenant_id,id)
);
CREATE INDEX growth_trail_thread ON growth_trail_comments(tenant_id,campus_id,note_id,created_at,id);

CREATE TABLE growth_trail_feedback (
  tenant_id uuid NOT NULL, campus_id uuid NOT NULL, note_id uuid NOT NULL,
  comment_id uuid, actor_id uuid NOT NULL, kind text NOT NULL CHECK (kind IN ('LIKE','REPORT')),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  UNIQUE NULLS NOT DISTINCT (tenant_id,campus_id,note_id,comment_id,kind,actor_id),
  FOREIGN KEY (tenant_id,campus_id,note_id) REFERENCES growth_trail_notes ON DELETE CASCADE,
  FOREIGN KEY (tenant_id,campus_id,note_id,comment_id) REFERENCES growth_trail_comments ON DELETE CASCADE,
  FOREIGN KEY (tenant_id,actor_id) REFERENCES memberships(tenant_id,id)
);

CREATE TABLE growth_trail_media (
  tenant_id uuid NOT NULL, campus_id uuid NOT NULL, id uuid NOT NULL,
  author_id uuid NOT NULL, class_ref varchar(80) NOT NULL,
  note_id uuid, mime text NOT NULL CHECK (mime IN ('image/jpeg','image/png','image/webp','video/mp4','video/quicktime','video/webm')),
  size_bytes bigint NOT NULL CHECK (size_bytes>0 AND size_bytes<=9007199254740991),
  received bigint NOT NULL DEFAULT 0 CHECK (received>=0 AND received<=size_bytes),
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  CHECK (note_id IS NULL OR received=size_bytes),
  PRIMARY KEY (tenant_id,campus_id,id),
  FOREIGN KEY (tenant_id,campus_id) REFERENCES campuses(tenant_id,id),
  FOREIGN KEY (tenant_id,campus_id,note_id) REFERENCES growth_trail_notes ON DELETE CASCADE,
  FOREIGN KEY (tenant_id,author_id) REFERENCES memberships(tenant_id,id)
);
CREATE INDEX growth_trail_attached ON growth_trail_media(tenant_id,campus_id,note_id);
CREATE INDEX growth_trail_pending ON growth_trail_media(tenant_id,campus_id,updated_at) WHERE note_id IS NULL;

CREATE TABLE growth_trail_parts (
  tenant_id uuid NOT NULL, campus_id uuid NOT NULL, file_id uuid NOT NULL,
  part_number bigint NOT NULL CHECK(part_number>=0), checksum text NOT NULL CHECK (checksum ~ '^[a-f0-9]{64}$'),
  encrypted bytea NOT NULL CHECK (octet_length(encrypted) BETWEEN 30 AND 524317),
  PRIMARY KEY (tenant_id,campus_id,file_id,part_number),
  FOREIGN KEY (tenant_id,campus_id,file_id) REFERENCES growth_trail_media ON DELETE CASCADE
);

-- No journal text, file names, credentials, family details or media in the audit log.
CREATE TABLE growth_trail_events (
  tenant_id uuid NOT NULL, campus_id uuid NOT NULL, id uuid NOT NULL, note_id uuid NOT NULL,
  actor_id uuid NOT NULL, comment_id uuid,
  action text NOT NULL CHECK (action IN ('publish','edit','remove','comment','edit-comment','remove-comment','report')),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (tenant_id,campus_id,id),
  FOREIGN KEY (tenant_id,campus_id) REFERENCES campuses(tenant_id,id),
  FOREIGN KEY (tenant_id,actor_id) REFERENCES memberships(tenant_id,id)
);
CREATE UNIQUE INDEX growth_trail_issued_notes ON growth_trail_events(tenant_id,campus_id,note_id) WHERE action='publish';
CREATE INDEX growth_trail_actor_events ON growth_trail_events(tenant_id,campus_id,actor_id,created_at DESC);
