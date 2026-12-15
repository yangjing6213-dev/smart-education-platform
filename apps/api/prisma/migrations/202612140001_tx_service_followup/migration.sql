BEGIN;
SET LOCAL lock_timeout = '5s';
CREATE TABLE learning_review_history (
  tenant_id uuid NOT NULL, campus_id uuid NOT NULL, student_id uuid NOT NULL,
  summary_date date NOT NULL, revision bigint GENERATED ALWAYS AS IDENTITY,
  source_hash char(64), snapshot jsonb NOT NULL,
  PRIMARY KEY (tenant_id, campus_id, student_id, summary_date, revision),
  FOREIGN KEY (tenant_id, campus_id, student_id) REFERENCES students(tenant_id, campus_id, id)
);
CREATE TABLE learning_contact_completions (
  tenant_id uuid NOT NULL, campus_id uuid NOT NULL, student_id uuid NOT NULL,
  intent_id uuid NOT NULL, relationship_id uuid NOT NULL,
  requested_at timestamptz NOT NULL, completed_at timestamptz NOT NULL DEFAULT now(),
  handled_by uuid NOT NULL,
  PRIMARY KEY (tenant_id, campus_id, intent_id),
  FOREIGN KEY (tenant_id, campus_id, student_id) REFERENCES students(tenant_id, campus_id, id)
);
ALTER TABLE web_contact_inbox
  ADD COLUMN campus_preference varchar(180),
  ADD COLUMN owner_id uuid,
  ADD COLUMN status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','CONTACTED','BOOKED','CLOSED')),
  ADD COLUMN version integer NOT NULL DEFAULT 1 CHECK (version > 0);
CREATE TABLE web_contact_events (
  tenant_id uuid NOT NULL, campus_id uuid NOT NULL, message_id uuid NOT NULL,
  version integer NOT NULL, actor_id uuid NOT NULL, action text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, campus_id, message_id, version),
  FOREIGN KEY (tenant_id, campus_id, message_id) REFERENCES web_contact_inbox(tenant_id,campus_id,id)
);
COMMIT;
