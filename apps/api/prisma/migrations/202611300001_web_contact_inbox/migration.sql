BEGIN;
SET LOCAL lock_timeout = '5s';
CREATE TABLE web_contact_inbox (
  tenant_id uuid NOT NULL,
  campus_id uuid NOT NULL,
  id uuid NOT NULL,
  contact_name varchar(40) NOT NULL CHECK (length(trim(contact_name)) > 0),
  phone varchar(11) NOT NULL CHECK (phone ~ '^1[3-9][0-9]{9}$'),
  topic varchar(7) CHECK (topic IN ('care', 'team', 'routine')),
  received_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, campus_id, id),
  CONSTRAINT web_contact_inbox_campus_fk FOREIGN KEY (tenant_id, campus_id)
    REFERENCES campuses (tenant_id, id) ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX web_contact_inbox_recent_idx ON web_contact_inbox (tenant_id, campus_id, received_at DESC, id DESC);
COMMIT;
