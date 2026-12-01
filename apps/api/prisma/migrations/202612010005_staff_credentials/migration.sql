-- A1.652 local continuation only. Remote migration and table grants need separate approval.
SET lock_timeout='5s';
SET statement_timeout='30s';
CREATE TABLE staff_credentials (
 tenant_id uuid NOT NULL,campus_id uuid NOT NULL,id uuid NOT NULL DEFAULT gen_random_uuid(),staff_membership_id uuid NOT NULL,
 category varchar(24) NOT NULL CHECK(category IN ('TEACHING_QUALIFICATION','FIRST_AID_TRAINING','CHILDCARE_TRAINING')),
 issue_date date NOT NULL CHECK(issue_date>=date '0001-01-01'),expiry_date date NOT NULL CHECK(expiry_date<=date '9999-12-31'),
 responsible_role varchar(16) NOT NULL CHECK(responsible_role IN ('CAMPUS_OWNER','STAFF_MEMBER')),
 version integer NOT NULL DEFAULT 1 CHECK(version>0),created_by_membership_id uuid NOT NULL,updated_by_membership_id uuid NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(tenant_id,campus_id,id),UNIQUE(tenant_id,campus_id,staff_membership_id,category),
 FOREIGN KEY(tenant_id,staff_membership_id,campus_id) REFERENCES membership_campuses(tenant_id,membership_id,campus_id) ON DELETE RESTRICT,
 FOREIGN KEY(tenant_id,created_by_membership_id,campus_id) REFERENCES membership_campuses(tenant_id,membership_id,campus_id) ON DELETE RESTRICT,
 FOREIGN KEY(tenant_id,updated_by_membership_id,campus_id) REFERENCES membership_campuses(tenant_id,membership_id,campus_id) ON DELETE RESTRICT,
 CHECK(expiry_date>=issue_date),CHECK(updated_at>=created_at)
);
CREATE INDEX staff_credentials_scope_time ON staff_credentials(tenant_id,campus_id,updated_at DESC);
CREATE TABLE staff_credential_events (
 tenant_id uuid NOT NULL,campus_id uuid NOT NULL,id uuid PRIMARY KEY DEFAULT gen_random_uuid(),credential_id uuid NOT NULL,actor_membership_id uuid NOT NULL,
 version integer NOT NULL CHECK(version>0),action varchar(8) NOT NULL,
 issue_date date NOT NULL,expiry_date date NOT NULL,responsible_role varchar(16) NOT NULL CHECK(responsible_role IN ('CAMPUS_OWNER','STAFF_MEMBER')),
 updated_at timestamptz NOT NULL,occurred_at timestamptz NOT NULL DEFAULT now(),
 CHECK((version=1 AND action='CREATED') OR (version>1 AND action='UPDATED')),CHECK(expiry_date>=issue_date),
 UNIQUE(tenant_id,campus_id,credential_id,version),
 FOREIGN KEY(tenant_id,campus_id,credential_id) REFERENCES staff_credentials(tenant_id,campus_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(tenant_id,actor_membership_id,campus_id) REFERENCES membership_campuses(tenant_id,membership_id,campus_id) ON DELETE RESTRICT
);
CREATE INDEX staff_credential_events_scope_time ON staff_credential_events(tenant_id,campus_id,occurred_at DESC);
