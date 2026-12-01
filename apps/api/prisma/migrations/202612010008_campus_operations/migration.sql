SET lock_timeout = '5s';
CREATE TABLE guardian_purpose_consents (
 tenant_id uuid NOT NULL, campus_id uuid NOT NULL, id uuid NOT NULL,
 relationship_id uuid NOT NULL, student_id uuid NOT NULL, guardian_user_id uuid NOT NULL,
 purpose varchar(24) NOT NULL CHECK(purpose IN ('CARE_RECORD','HEALTH_SUPPORT')),
 notice_version varchar(48) NOT NULL, status varchar(16) NOT NULL DEFAULT 'ACTIVE' CHECK(status IN ('ACTIVE','REVOKED')),
 version integer NOT NULL DEFAULT 1 CHECK(version>0), confirmed_at timestamptz NOT NULL DEFAULT clock_timestamp(),withdrawn_at timestamptz,
 PRIMARY KEY(tenant_id,campus_id,id),
 FOREIGN KEY(tenant_id,campus_id,relationship_id,student_id,guardian_user_id) REFERENCES guardian_relationships(tenant_id,campus_id,id,student_id,guardian_user_id) ON DELETE RESTRICT,
 CHECK((status='ACTIVE' AND withdrawn_at IS NULL) OR (status='REVOKED' AND withdrawn_at IS NOT NULL))
);
CREATE UNIQUE INDEX guardian_purpose_active_idx ON guardian_purpose_consents(tenant_id,campus_id,relationship_id,purpose) WHERE status='ACTIVE';
CREATE TABLE campus_consent_reviews (
 tenant_id uuid NOT NULL,campus_id uuid NOT NULL,id uuid NOT NULL,consent_id uuid NOT NULL,
 consent_version integer NOT NULL CHECK(consent_version>0),purpose varchar(24) NOT NULL CHECK(purpose IN ('CARE_RECORD','HEALTH_SUPPORT','LEARNING_SUPPORT')),
 version integer NOT NULL CHECK(version>0), action varchar(24) NOT NULL CHECK(action IN ('REVIEWED','REQUIRED_HOLD')),
 actor_membership_id uuid NOT NULL,occurred_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(tenant_id,campus_id,id),UNIQUE(tenant_id,campus_id,consent_id,version),
 FOREIGN KEY(tenant_id,campus_id) REFERENCES campuses(tenant_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(tenant_id,campus_id,actor_membership_id) REFERENCES membership_campuses(tenant_id,campus_id,membership_id) ON DELETE RESTRICT
);
CREATE INDEX campus_consent_review_scope_idx ON campus_consent_reviews(tenant_id,campus_id,consent_id,version DESC);
CREATE TABLE campus_privacy_requests (
 tenant_id uuid NOT NULL,campus_id uuid NOT NULL,id uuid NOT NULL,relationship_id uuid NOT NULL,student_id uuid NOT NULL,guardian_user_id uuid NOT NULL,
 type varchar(16) NOT NULL CHECK(type IN ('ACCESS','CORRECT','COPY','DELETE')),
 status varchar(16) NOT NULL DEFAULT 'SUBMITTED' CHECK(status IN ('SUBMITTED','IN_REVIEW','RESPONDED','WITHDRAWN')),
 version integer NOT NULL DEFAULT 1 CHECK(version>0),response_ciphertext text CHECK(response_ciphertext IS NULL OR length(response_ciphertext)<=8192),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(tenant_id,campus_id,id),FOREIGN KEY(tenant_id,campus_id,relationship_id,student_id,guardian_user_id) REFERENCES guardian_relationships(tenant_id,campus_id,id,student_id,guardian_user_id) ON DELETE RESTRICT,
 CHECK((status='RESPONDED' AND response_ciphertext IS NOT NULL) OR status<>'RESPONDED')
);
CREATE UNIQUE INDEX campus_privacy_open_idx ON campus_privacy_requests(tenant_id,campus_id,relationship_id,type) WHERE status IN ('SUBMITTED','IN_REVIEW');
CREATE TABLE campus_staff_operations (
 tenant_id uuid NOT NULL,campus_id uuid NOT NULL,id uuid NOT NULL,
 kind varchar(24) NOT NULL CHECK(kind IN ('MATERIAL','REVIEW','RECRUITMENT')),
 subject_membership_id uuid, details jsonb NOT NULL CHECK(jsonb_typeof(details)='object'),
 status varchar(24) NOT NULL,version integer NOT NULL DEFAULT 1 CHECK(version>0),
 created_by_membership_id uuid NOT NULL,created_at timestamptz NOT NULL DEFAULT clock_timestamp(),updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(tenant_id,campus_id,id),FOREIGN KEY(tenant_id,campus_id) REFERENCES campuses(tenant_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(tenant_id,campus_id,subject_membership_id) REFERENCES membership_campuses(tenant_id,campus_id,membership_id) ON DELETE RESTRICT,
 FOREIGN KEY(tenant_id,campus_id,created_by_membership_id) REFERENCES membership_campuses(tenant_id,campus_id,membership_id) ON DELETE RESTRICT,
 CHECK((kind='RECRUITMENT' AND subject_membership_id IS NULL AND status IN ('TO_CONTACT','CONTACTED','INTERVIEW_SCHEDULED','INTERVIEW_COMPLETED','OFFERED','CLOSED')) OR (kind='MATERIAL' AND subject_membership_id IS NOT NULL AND status IN ('PENDING_REVIEW','REVIEWED','NEEDS_FOLLOW_UP')) OR (kind='REVIEW' AND subject_membership_id IS NOT NULL AND status IN ('PENDING_REVIEW','CONFIRMED','FOLLOW_UP')))
);
CREATE INDEX campus_staff_operations_scope_idx ON campus_staff_operations(tenant_id,campus_id,created_at DESC,id);
CREATE TABLE campus_admin_operation_events (
 tenant_id uuid NOT NULL,campus_id uuid NOT NULL,id uuid NOT NULL,
 subject_id uuid NOT NULL,version integer NOT NULL CHECK(version>0),
 domain varchar(24) NOT NULL CHECK(domain IN ('CONSENT','PRIVACY','STAFF_OPERATIONS')),
 action varchar(48) NOT NULL,actor_membership_id uuid NOT NULL,occurred_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(tenant_id,campus_id,id),FOREIGN KEY(tenant_id,campus_id,actor_membership_id) REFERENCES membership_campuses(tenant_id,campus_id,membership_id) ON DELETE RESTRICT
);
CREATE INDEX campus_admin_operation_events_scope_idx ON campus_admin_operation_events(tenant_id,campus_id,occurred_at DESC,id DESC);
CREATE FUNCTION reject_campus_admin_event_mutation() RETURNS trigger LANGUAGE plpgsql AS $$BEGIN RAISE EXCEPTION 'append-only operation history'; END$$;
CREATE TRIGGER campus_admin_events_immutable BEFORE UPDATE OR DELETE ON campus_admin_operation_events FOR EACH ROW EXECUTE FUNCTION reject_campus_admin_event_mutation();
CREATE TRIGGER campus_consent_reviews_immutable BEFORE UPDATE OR DELETE ON campus_consent_reviews FOR EACH ROW EXECUTE FUNCTION reject_campus_admin_event_mutation();
