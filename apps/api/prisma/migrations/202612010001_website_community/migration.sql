-- A1.652: additive website/Mini community records; preserve all existing data.
SET lock_timeout = '5s';
SET statement_timeout = '30s';
CREATE TABLE web_teacher_profiles (
  tenant_id uuid NOT NULL, campus_id uuid NOT NULL, id uuid NOT NULL,
  name varchar(60) NOT NULL, education varchar(80) NOT NULL, position varchar(80) NOT NULL,
  specialties varchar(240) NOT NULL, status varchar(16) NOT NULL DEFAULT 'DRAFT',
  photo bytea, version integer NOT NULL DEFAULT 1, updated_by uuid NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, campus_id, id),
  FOREIGN KEY (tenant_id, campus_id) REFERENCES campuses(tenant_id, id) ON DELETE RESTRICT,
  CHECK (status IN ('DRAFT','PUBLISHED','ARCHIVED')), CHECK (version > 0),
  CHECK (photo IS NULL OR octet_length(photo) BETWEEN 33 AND 3145728)
);
CREATE INDEX web_teacher_public_idx ON web_teacher_profiles(tenant_id,campus_id,status,updated_at DESC);
CREATE TABLE web_parent_reviews (
  tenant_id uuid NOT NULL, campus_id uuid NOT NULL, id uuid NOT NULL, author_id uuid NOT NULL,
  body varchar(600) NOT NULL, rating integer NOT NULL, consent boolean NOT NULL,
  status varchar(16) NOT NULL DEFAULT 'SUBMITTED', featured boolean NOT NULL DEFAULT false,
  version integer NOT NULL DEFAULT 1, review_note varchar(300) NOT NULL DEFAULT '',
  reviewed_by uuid, updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id,campus_id,id),
  UNIQUE (tenant_id,campus_id,author_id),
  FOREIGN KEY (tenant_id,campus_id) REFERENCES campuses(tenant_id,id) ON DELETE RESTRICT,
  CHECK (rating BETWEEN 1 AND 5), CHECK (version > 0),
  CHECK (status IN ('SUBMITTED','APPROVED','REJECTED','WITHDRAWN')),
  CHECK (NOT featured OR (status = 'APPROVED' AND consent))
);
CREATE INDEX web_parent_review_public_idx ON web_parent_reviews(tenant_id,campus_id,status,featured,updated_at DESC);
CREATE TABLE web_community_events (
  id uuid PRIMARY KEY, tenant_id uuid NOT NULL, campus_id uuid NOT NULL, record_id uuid NOT NULL,
  kind varchar(16) NOT NULL, action varchar(24) NOT NULL, version integer NOT NULL, actor_id uuid NOT NULL,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (tenant_id,campus_id) REFERENCES campuses(tenant_id,id) ON DELETE RESTRICT,
  CHECK (kind IN ('TEACHER','REVIEW')), CHECK (version > 0),
  CHECK (action IN ('SAVED','PHOTO_SAVED','SUBMITTED','WITHDRAWN','APPROVED','REJECTED'))
);
CREATE INDEX web_community_events_scope_idx ON web_community_events(tenant_id,campus_id,record_id,occurred_at DESC);
