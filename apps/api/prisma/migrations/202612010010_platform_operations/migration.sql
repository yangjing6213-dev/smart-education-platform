SET lock_timeout='5s';
-- Separate, explicitly provisioned authority. No row is seeded by this migration.
-- Institution membership roles and their check constraint remain unchanged.
CREATE TABLE platform_operator_authorizations (
 user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE RESTRICT,
 role varchar(24) NOT NULL CHECK(role='PLATFORM_ADMIN'),
 status varchar(16) NOT NULL CHECK(status IN ('ACTIVE','SUSPENDED')),
 anchor_tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
 granted_by_user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
 granted_at timestamptz NOT NULL DEFAULT clock_timestamp(),version integer NOT NULL DEFAULT 1 CHECK(version>0)
);
CREATE TABLE platform_tenant_settings (
 tenant_id uuid PRIMARY KEY REFERENCES tenants(id) ON DELETE RESTRICT,
 plan varchar(16) NOT NULL CHECK(plan IN ('BASIC','STANDARD','EXPANDED')),
 version integer NOT NULL DEFAULT 1 CHECK(version>0),updated_by_user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
 updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE platform_support_cases (
 tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,id uuid PRIMARY KEY,
 category varchar(24) NOT NULL CHECK(category IN ('ACCOUNT_ACCESS','QUOTA_CHANGE')),
 priority varchar(16) NOT NULL CHECK(priority IN ('NORMAL','HIGH')),
 status varchar(16) NOT NULL DEFAULT 'OPEN' CHECK(status IN ('OPEN','IN_PROGRESS','CLOSED')),
 version integer NOT NULL DEFAULT 1 CHECK(version>0),created_by_user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE platform_operation_events (
 id uuid PRIMARY KEY,tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
 subject_id uuid NOT NULL,kind varchar(16) NOT NULL CHECK(kind IN ('TENANT','SUPPORT')),
 version integer NOT NULL CHECK(version>0),action varchar(48) NOT NULL,actor_user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
 occurred_at timestamptz NOT NULL DEFAULT clock_timestamp(),UNIQUE(tenant_id,kind,subject_id,version)
);
CREATE INDEX platform_operation_events_subject_idx ON platform_operation_events(tenant_id,kind,subject_id,version);
CREATE INDEX platform_support_cases_tenant_idx ON platform_support_cases(tenant_id,created_at DESC,id);
CREATE TRIGGER platform_operation_events_immutable BEFORE UPDATE OR DELETE ON platform_operation_events FOR EACH ROW EXECUTE FUNCTION reject_campus_admin_event_mutation();
