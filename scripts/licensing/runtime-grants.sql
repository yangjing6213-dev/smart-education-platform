\set ON_ERROR_STOP on
-- Run as the schema administrator, with -v runtime_role=<existing application role>.
-- This additive template does not replace the product's existing business permissions.
BEGIN;
SET LOCAL search_path=pg_catalog,public;
SELECT set_config('licensing.runtime_role', :'runtime_role', true) AS input \gset
DO $check$
DECLARE r record; table_name text;
BEGIN
  SELECT * INTO STRICT r FROM pg_roles WHERE rolname=current_setting('licensing.runtime_role');
  IF r.rolsuper OR r.rolcreaterole OR r.rolcreatedb OR r.rolreplication OR r.rolbypassrls OR
     has_schema_privilege(r.oid,'public','CREATE') OR EXISTS (
       SELECT 1 FROM pg_roles p WHERE (p.rolsuper OR p.rolcreaterole OR p.rolbypassrls OR p.rolname IN ('pg_write_all_data','pg_read_server_files','pg_write_server_files','pg_execute_server_program'))
       AND pg_has_role(r.oid,p.oid,'MEMBER')
     ) THEN RAISE EXCEPTION 'Use an existing dedicated application role without elevated or inherited administrative privileges'; END IF;
  FOREACH table_name IN ARRAY ARRAY['licensing_platform_owners','organization_licenses','organization_license_codes','organization_admin_invitations','licensing_request_receipts','organization_authorization_events'] LOOP
    IF EXISTS (SELECT 1 FROM pg_class c WHERE c.oid=to_regclass('public.'||table_name) AND pg_has_role(r.oid,c.relowner,'MEMBER')) THEN
      RAISE EXCEPTION 'The application role must not own licensing tables'; END IF;
    IF EXISTS (SELECT 1 FROM pg_class c CROSS JOIN LATERAL aclexplode(c.relacl) a WHERE c.oid=to_regclass('public.'||table_name) AND a.grantee=0) OR
       EXISTS (SELECT 1 FROM pg_attribute c CROSS JOIN LATERAL aclexplode(c.attacl) a WHERE c.attrelid=to_regclass('public.'||table_name) AND a.grantee=0) THEN
      RAISE EXCEPTION 'Unexpected PUBLIC table/column privilege; review existing defaults before applying'; END IF;
  END LOOP;
  IF has_any_column_privilege(r.oid,'public.licensing_platform_owners','INSERT,UPDATE,REFERENCES') OR
     has_table_privilege(r.oid,'public.licensing_platform_owners','DELETE,TRUNCATE,TRIGGER') THEN
    RAISE EXCEPTION 'Application role already holds owner-binding write privileges; review before applying'; END IF;
END;
$check$;
GRANT USAGE ON SCHEMA public TO :"runtime_role";
GRANT SELECT ON public.licensing_platform_owners TO :"runtime_role";
GRANT SELECT,INSERT ON public.organization_licenses,public.organization_license_codes,public.organization_admin_invitations,
  public.licensing_request_receipts,public.organization_authorization_events TO :"runtime_role";
GRANT UPDATE(control_state,starts_at,ends_at,generation,version,features,brand,updated_at) ON public.organization_licenses TO :"runtime_role";
GRANT UPDATE(state,redeemed_by,redeemed_at) ON public.organization_license_codes TO :"runtime_role";
GRANT UPDATE(state,used_by,used_at) ON public.organization_admin_invitations TO :"runtime_role";
GRANT SELECT, INSERT ON public.tenants,public.campuses,public.users,public.memberships,public.membership_campuses,public.invite_auth_accounts,public.invite_auth_sessions TO :"runtime_role";
-- FOR SHARE on the identity and tenant rows requires one UPDATE column on these existing tables.
-- status is already used by the existing status-management operations.
GRANT UPDATE(status) ON public.users,public.tenants TO :"runtime_role";
GRANT UPDATE(role,version,updated_at) ON public.memberships TO :"runtime_role";
GRANT UPDATE(selected_tenant_id) ON public.invite_auth_sessions TO :"runtime_role";
-- Existing session lifecycle creates, looks up and revokes bearer sessions.
GRANT DELETE ON public.invite_auth_sessions TO :"runtime_role";
COMMIT;
