\set ON_ERROR_STOP on
-- Run immediately before the first switchover, with its approved identifiers and the runtime role.
BEGIN READ ONLY;
SELECT set_config('licensing.gate_tenant',(:'tenant_id')::uuid::text,true) AS tenant,
       set_config('licensing.gate_ref',:'public_ref',true) AS campus_ref,
       set_config('licensing.gate_owner',(:'owner_id')::uuid::text,true) AS actor \gset
DO $check$
DECLARE tenant uuid:=current_setting('licensing.gate_tenant')::uuid;
BEGIN
  IF NOT EXISTS(SELECT 1 FROM licensing_platform_owners p JOIN users u ON u.id=p.user_id JOIN invite_auth_accounts a ON a.user_id=p.user_id
               WHERE p.user_id=current_setting('licensing.gate_owner')::uuid AND u.status='ACTIVE') OR
     (SELECT count(*)<>1 OR NOT coalesce(bool_and(c.tenant_id=tenant AND c.status='ACTIVE'),false)
        FROM campuses c WHERE c.public_profile_ref=current_setting('licensing.gate_ref')) OR
     NOT EXISTS(SELECT 1 FROM tenants t JOIN organization_licenses l ON l.tenant_id=t.id WHERE t.id=tenant AND t.status='ACTIVE'
        AND l.control_state='OPEN' AND l.starts_at<=clock_timestamp() AND l.ends_at>clock_timestamp() AND 'core'=ANY(l.features)) OR
     NOT EXISTS(SELECT 1 FROM organization_authorization_events WHERE tenant_id=tenant AND action='INITIAL_GRANT' AND result='SUCCESS') THEN
    RAISE EXCEPTION 'Legacy entry, active owner, or explicitly approved current license was not verified; leave traffic on its current target';
  END IF;
END;
$check$;
COMMIT;
