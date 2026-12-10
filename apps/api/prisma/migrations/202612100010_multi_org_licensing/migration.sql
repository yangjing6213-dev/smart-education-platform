BEGIN;
-- Existing accounts, campus references and business IDs are retained. Resolve exceptions offline.
DO $check$
BEGIN
  IF EXISTS (SELECT 1 FROM tenants GROUP BY lower(slug) HAVING count(*) > 1) THEN
    RAISE EXCEPTION 'LICENSING_PREFLIGHT: ambiguous tenant slugs; run the read-only inventory';
  END IF;
  IF EXISTS (SELECT 1 FROM memberships WHERE status <> 'REVOKED' GROUP BY tenant_id,user_id HAVING count(*) > 1) THEN
    RAISE EXCEPTION 'LICENSING_PREFLIGHT: duplicate memberships; review campus links before enforcing uniqueness';
  END IF;
END;
$check$;

CREATE UNIQUE INDEX tenants_licensing_slug_ci ON tenants(lower(slug));
-- The transfer workflow preserves revoked historical membership IDs and their business associations.
CREATE UNIQUE INDEX memberships_tenant_user_key ON memberships(tenant_id,user_id) WHERE status <> 'REVOKED';
ALTER TABLE invite_auth_sessions ADD COLUMN selected_tenant_id uuid REFERENCES tenants(id) ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE licensing_platform_owners (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  created_at timestamptz(6) NOT NULL DEFAULT now()
);
CREATE TABLE organization_licenses (
  tenant_id uuid PRIMARY KEY REFERENCES tenants(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  control_state varchar(10) NOT NULL DEFAULT 'OPEN' CHECK (control_state IN ('OPEN','SUSPENDED','REVOKED')),
  starts_at timestamptz(6), ends_at timestamptz(6),
  generation integer NOT NULL DEFAULT 1 CHECK (generation > 0),
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  plan varchar(16) NOT NULL DEFAULT 'STANDARD' CHECK (plan = 'STANDARD'),
  features text[] NOT NULL DEFAULT '{}' CHECK (features <@ ARRAY['core','fees','attendance']::text[]),
  contact varchar(120) NOT NULL DEFAULT '', brand jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(brand)='object'),
  updated_at timestamptz(6) NOT NULL DEFAULT now(),
  CHECK ((starts_at IS NULL AND ends_at IS NULL) OR (starts_at IS NOT NULL AND ends_at IS NOT NULL AND ends_at>starts_at))
);
-- An unactivated row confers no commercial rights. The authorized historical grant is applied separately.
INSERT INTO organization_licenses(tenant_id) SELECT id FROM tenants;
CREATE TABLE organization_license_codes (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL REFERENCES organization_licenses(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
  digest char(64) NOT NULL UNIQUE, suffix char(6) NOT NULL,
  generation integer NOT NULL, kind varchar(12) NOT NULL CHECK (kind IN ('ACTIVATE','RENEW')),
  days integer NOT NULL CHECK (days BETWEEN 1 AND 36500), redeem_by timestamptz(6) NOT NULL,
  features text[] NOT NULL CHECK (features <@ ARRAY['core','fees','attendance']::text[]),
  state varchar(12) NOT NULL DEFAULT 'UNUSED' CHECK(state IN ('UNUSED','REDEEMED','VOID')),
  created_by uuid NOT NULL REFERENCES users(id), created_at timestamptz(6) NOT NULL DEFAULT now(),
  redeemed_by uuid REFERENCES users(id), redeemed_at timestamptz(6),
  CHECK ((state='REDEEMED')=(redeemed_by IS NOT NULL) AND (state='REDEEMED')=(redeemed_at IS NOT NULL))
);
CREATE INDEX organization_codes_scope_time ON organization_license_codes(tenant_id,created_at DESC);
CREATE TABLE organization_admin_invitations (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL REFERENCES organization_licenses(tenant_id) ON DELETE RESTRICT ON UPDATE CASCADE,
  digest char(64) NOT NULL UNIQUE, suffix char(6) NOT NULL,
  role varchar(24) NOT NULL DEFAULT 'INSTITUTION_ADMIN' CHECK (role='INSTITUTION_ADMIN'),
  expires_at timestamptz(6) NOT NULL,
  state varchar(12) NOT NULL DEFAULT 'UNUSED' CHECK(state IN ('UNUSED','ACCEPTED','VOID')),
  created_by uuid NOT NULL REFERENCES users(id), created_at timestamptz(6) NOT NULL DEFAULT now(),
  used_by uuid REFERENCES users(id), used_at timestamptz(6),
  CHECK ((state='ACCEPTED')=(used_by IS NOT NULL) AND (state='ACCEPTED')=(used_at IS NOT NULL))
);
CREATE INDEX organization_invites_scope_time ON organization_admin_invitations(tenant_id,created_at DESC);
CREATE TABLE licensing_request_receipts (
  scope_hash char(64) NOT NULL, request_id varchar(100) NOT NULL,
  fingerprint char(64) NOT NULL, response jsonb NOT NULL, created_at timestamptz(6) NOT NULL DEFAULT now(),
  PRIMARY KEY(scope_hash,request_id)
);
CREATE TABLE organization_authorization_events (
  id uuid PRIMARY KEY, tenant_id uuid REFERENCES tenants(id) ON DELETE RESTRICT ON UPDATE CASCADE, actor_id uuid,
  action varchar(32) NOT NULL, result varchar(8) NOT NULL CHECK(result IN ('SUCCESS','DENIED')),
  request_id varchar(100), reason varchar(240), before_state jsonb, after_state jsonb,
  created_at timestamptz(6) NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX licensing_event_scope_time ON organization_authorization_events(tenant_id,created_at DESC);
CREATE INDEX licensing_event_actor_time ON organization_authorization_events(actor_id,action,created_at DESC);
COMMIT;
