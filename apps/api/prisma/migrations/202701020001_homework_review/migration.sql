-- The class announcement never carries submitted work. A collection exists only
-- when explicitly enabled on a new publication. Old homework remains read-only.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';
CREATE TABLE homework_collections (
  tenant_id uuid NOT NULL, campus_id uuid NOT NULL, note_id uuid NOT NULL,
  reviewer_id uuid NOT NULL, deadline timestamptz, closed boolean NOT NULL DEFAULT false,
  version integer NOT NULL DEFAULT 1 CHECK(version>0),
  PRIMARY KEY (tenant_id,campus_id,note_id),
  FOREIGN KEY (tenant_id,campus_id,note_id) REFERENCES growth_trail_notes ON DELETE RESTRICT,
  FOREIGN KEY (tenant_id,reviewer_id) REFERENCES memberships(tenant_id,id)
);
CREATE INDEX homework_reviewer ON homework_collections(tenant_id,campus_id,reviewer_id,note_id);

CREATE TABLE homework_slots (
  tenant_id uuid NOT NULL, campus_id uuid NOT NULL, note_id uuid NOT NULL, id uuid NOT NULL DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL, linked boolean NOT NULL,
  version integer NOT NULL DEFAULT 0 CHECK(version>=0), turn integer NOT NULL DEFAULT 0 CHECK(turn>=0),
  state text NOT NULL DEFAULT 'missing' CHECK(state IN ('missing','pending','grading','revise','done')),
  draft jsonb CHECK (draft IS NULL OR (state='grading' AND jsonb_typeof(draft)='object')),
  CHECK ((turn=0)=(state='missing') AND (linked OR turn=0)),
  PRIMARY KEY (tenant_id,campus_id,id),
  UNIQUE (tenant_id,campus_id,note_id,student_id),
  FOREIGN KEY (tenant_id,campus_id,note_id) REFERENCES homework_collections ON DELETE RESTRICT,
  FOREIGN KEY (tenant_id,campus_id,student_id) REFERENCES students(tenant_id,campus_id,id)
);
CREATE TABLE homework_submissions (
  tenant_id uuid NOT NULL, campus_id uuid NOT NULL, slot_id uuid NOT NULL, turn integer NOT NULL CHECK(turn>0),
  author_id uuid NOT NULL, message text NOT NULL CHECK(length(message)<=500),
  files jsonb NOT NULL CHECK(jsonb_typeof(files)='array' AND jsonb_array_length(files) BETWEEN 1 AND 10),
  submitted_at timestamptz NOT NULL DEFAULT clock_timestamp(), late boolean NOT NULL,
  PRIMARY KEY (tenant_id,campus_id,slot_id,turn),
  FOREIGN KEY (tenant_id,campus_id,slot_id) REFERENCES homework_slots,
  FOREIGN KEY (tenant_id,author_id) REFERENCES memberships(tenant_id,id)
);
CREATE TABLE homework_releases (
  tenant_id uuid NOT NULL, campus_id uuid NOT NULL, id uuid NOT NULL DEFAULT gen_random_uuid(),
  slot_id uuid NOT NULL, turn integer NOT NULL, reviewer_id uuid NOT NULL,
  feedback jsonb NOT NULL CHECK(jsonb_typeof(feedback)='object'),
  corrected boolean NOT NULL, published_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  withdrawn_at timestamptz, reason text,
  CHECK((withdrawn_at IS NULL)=(reason IS NULL) AND (reason IS NULL OR length(trim(reason)) BETWEEN 1 AND 300)),
  PRIMARY KEY (tenant_id,campus_id,id),
  FOREIGN KEY (tenant_id,campus_id,slot_id,turn) REFERENCES homework_submissions,
  FOREIGN KEY (tenant_id,reviewer_id) REFERENCES memberships(tenant_id,id)
);
CREATE UNIQUE INDEX homework_current_release ON homework_releases (tenant_id,campus_id,slot_id,turn) WHERE withdrawn_at IS NULL;
CREATE TABLE homework_reads (
  tenant_id uuid NOT NULL, campus_id uuid NOT NULL, release_id uuid NOT NULL, member_id uuid NOT NULL,
  read_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY(tenant_id,campus_id,release_id,member_id),
  FOREIGN KEY (tenant_id,campus_id,release_id) REFERENCES homework_releases,
  FOREIGN KEY (tenant_id,member_id) REFERENCES memberships(tenant_id,id)
);
-- Only owner and scope-checked readers see private files. No file id is
-- attachable via growth_trail_media or its old class-wide read path.
CREATE TABLE homework_files (
  tenant_id uuid NOT NULL, campus_id uuid NOT NULL, id uuid NOT NULL,
  slot_id uuid NOT NULL, author_id uuid NOT NULL, attached_turn integer,
  mime text NOT NULL CHECK(mime IN ('image/jpeg','image/png','image/webp','video/mp4','video/quicktime')),
  size_bytes integer NOT NULL CHECK(size_bytes BETWEEN 1 AND 52428800),
  received integer NOT NULL DEFAULT 0 CHECK(received BETWEEN 0 AND size_bytes),
  seconds double precision CHECK(seconds BETWEEN 0 AND 60),
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  CHECK ((seconds IS NOT NULL)=(received=size_bytes) AND (attached_turn IS NULL OR seconds IS NOT NULL)),
  PRIMARY KEY (tenant_id,campus_id,id),
  FOREIGN KEY (tenant_id,campus_id,slot_id) REFERENCES homework_slots,
  FOREIGN KEY (tenant_id,campus_id,slot_id,attached_turn) REFERENCES homework_submissions,
  FOREIGN KEY (tenant_id,author_id) REFERENCES memberships(tenant_id,id)
);
CREATE INDEX homework_pending_media ON homework_files(tenant_id,campus_id,slot_id,author_id,updated_at) WHERE attached_turn IS NULL;
CREATE TABLE homework_parts (
  tenant_id uuid NOT NULL, campus_id uuid NOT NULL, file_id uuid NOT NULL,
  part_number integer NOT NULL CHECK(part_number BETWEEN 0 AND 99),
  original_checksum text NOT NULL CHECK(original_checksum ~ '^[a-f0-9]{64}$'),
  checksum text NOT NULL CHECK(checksum ~ '^[a-f0-9]{64}$'),
  encrypted bytea NOT NULL CHECK(octet_length(encrypted) BETWEEN 30 AND 524317),
  PRIMARY KEY(tenant_id,campus_id,file_id,part_number),
  FOREIGN KEY (tenant_id,campus_id,file_id) REFERENCES homework_files ON DELETE CASCADE
);
CREATE TABLE homework_activity (
  tenant_id uuid NOT NULL, campus_id uuid NOT NULL, note_id uuid NOT NULL, slot_id uuid,
  id uuid NOT NULL DEFAULT gen_random_uuid(), member_id uuid NOT NULL,
  action text NOT NULL CHECK(action IN ('begin','unlock','submit','grade','withdraw','close','handoff','supplement')),
  request_id uuid, fingerprint text, detail text, created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY(tenant_id,campus_id,id),
  UNIQUE(tenant_id,campus_id,member_id,request_id),
  FOREIGN KEY (tenant_id,campus_id,note_id) REFERENCES homework_collections,
  FOREIGN KEY (tenant_id,campus_id,slot_id) REFERENCES homework_slots,
  FOREIGN KEY (tenant_id,member_id) REFERENCES memberships(tenant_id,id)
);
CREATE INDEX homework_by_note ON homework_activity(tenant_id,campus_id,note_id,action,created_at);
COMMIT;
