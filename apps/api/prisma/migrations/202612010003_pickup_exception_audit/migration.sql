-- Local A1.652 continuation only. Remote execution requires separate approval.
SET lock_timeout = '5s';
SET statement_timeout = '30s';
CREATE TABLE pickup_exception_events (
  tenant_id uuid NOT NULL,
  campus_id uuid NOT NULL,
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  exception_id uuid NOT NULL,
  actor_membership_id uuid NOT NULL,
  version integer NOT NULL CHECK (version > 0),
  action varchar(16) NOT NULL CHECK (action IN ('REPORTED','FOLLOWED','RESOLVED')),
  occurred_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (tenant_id, campus_id, exception_id)
    REFERENCES pickup_exceptions(tenant_id, campus_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (tenant_id, actor_membership_id, campus_id)
    REFERENCES membership_campuses(tenant_id, membership_id, campus_id) ON DELETE RESTRICT,
  UNIQUE (tenant_id, campus_id, exception_id, version)
);
CREATE INDEX pickup_exception_events_scope_time ON pickup_exception_events(tenant_id, campus_id, occurred_at DESC);
