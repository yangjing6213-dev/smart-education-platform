-- A1.652 local continuation. Remote execution needs separate approval.
SET lock_timeout = '5s';
SET statement_timeout = '30s';
CREATE TABLE supply_requests (
 tenant_id uuid NOT NULL, campus_id uuid NOT NULL, id uuid NOT NULL DEFAULT gen_random_uuid(),
 class_ref varchar(80) NOT NULL,
 catalog varchar(24) NOT NULL CHECK (catalog IN ('STATIONERY_SET','ART_ACTIVITY_SET','CLEANING_SET','FIRST_AID_SET')),
 quantity integer NOT NULL CHECK (quantity BETWEEN 1 AND 20),
 purpose varchar(24) NOT NULL CHECK (purpose IN ('CLASS_ACTIVITY','DAILY_OPERATION','EMERGENCY_STOCK')),
 status varchar(16) NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT','SUBMITTED','RETURNED','READY','OUT_OF_STOCK','CANCELLED','CLAIMED')),
 version integer NOT NULL DEFAULT 1 CHECK (version>0),
 created_by_membership_id uuid NOT NULL, reviewed_by_membership_id uuid, claimed_by_membership_id uuid,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY (tenant_id,campus_id,id),
 FOREIGN KEY (tenant_id,campus_id,class_ref) REFERENCES campus_classes(tenant_id,campus_id,class_ref) ON DELETE RESTRICT,
 FOREIGN KEY (tenant_id,created_by_membership_id,campus_id) REFERENCES membership_campuses(tenant_id,membership_id,campus_id) ON DELETE RESTRICT,
 FOREIGN KEY (tenant_id,reviewed_by_membership_id,campus_id) REFERENCES membership_campuses(tenant_id,membership_id,campus_id) ON DELETE RESTRICT,
 FOREIGN KEY (tenant_id,claimed_by_membership_id,campus_id) REFERENCES membership_campuses(tenant_id,membership_id,campus_id) ON DELETE RESTRICT,
 CHECK (updated_at>=created_at),
 CHECK (status NOT IN ('RETURNED','READY','OUT_OF_STOCK','CLAIMED') OR reviewed_by_membership_id IS NOT NULL),
 CHECK ((status='CLAIMED')=(claimed_by_membership_id IS NOT NULL))
);
CREATE UNIQUE INDEX supply_requests_active_duplicate ON supply_requests(tenant_id,campus_id,class_ref,created_by_membership_id,catalog,purpose) WHERE status IN ('DRAFT','SUBMITTED','RETURNED','READY');
CREATE INDEX supply_requests_scope_time ON supply_requests(tenant_id,campus_id,updated_at DESC);
CREATE TABLE supply_request_events (
 tenant_id uuid NOT NULL, campus_id uuid NOT NULL, id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 request_id uuid NOT NULL, actor_membership_id uuid NOT NULL, version integer NOT NULL CHECK (version>0),
 action varchar(16) NOT NULL CHECK (action IN ('CREATED','EDITED','SUBMIT','CANCEL','CLAIM','CONFIRM','RETURN','OUT_OF_STOCK')),
 occurred_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY (tenant_id,campus_id,request_id) REFERENCES supply_requests(tenant_id,campus_id,id) ON DELETE RESTRICT,
 FOREIGN KEY (tenant_id,actor_membership_id,campus_id) REFERENCES membership_campuses(tenant_id,membership_id,campus_id) ON DELETE RESTRICT,
 UNIQUE (tenant_id,campus_id,request_id,version)
);
CREATE INDEX supply_request_events_scope_time ON supply_request_events(tenant_id,campus_id,occurred_at DESC);
