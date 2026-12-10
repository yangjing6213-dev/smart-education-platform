\set ON_ERROR_STOP on
-- Only use following separate authorization for this exact existing tenant and commercial terms.
BEGIN;
SET LOCAL search_path=pg_catalog,public;
SET LOCAL TIME ZONE 'UTC';
SELECT set_config('licensing.tenant',(:'tenant_id')::uuid::text,true) AS tenant,
       set_config('licensing.slug',:'expected_slug',true) AS slug,
       set_config('licensing.actor',(:'owner_id')::uuid::text,true) AS actor,
       set_config('licensing.request',(:'request_id')::uuid::text,true) AS request,
       set_config('licensing.start',:'starts_at',true) AS start_at,
       set_config('licensing.end',:'ends_at',true) AS end_at,
       set_config('licensing.features',:'features',true) AS features \gset
DO $op$
DECLARE
  tenant uuid:=current_setting('licensing.tenant')::uuid; actor uuid:=current_setting('licensing.actor')::uuid;
  first_at timestamptz:=current_setting('licensing.start')::timestamptz; last_at timestamptz:=current_setting('licensing.end')::timestamptz;
  grants text[]:=string_to_array(current_setting('licensing.features'),','); r organization_licenses%ROWTYPE; previous jsonb; desired jsonb;
BEGIN
  IF current_setting('licensing.start') !~ '(Z|[+-][0-9]{2}:[0-9]{2})$' OR current_setting('licensing.end') !~ '(Z|[+-][0-9]{2}:[0-9]{2})$' OR
     NOT isfinite(first_at) OR NOT isfinite(last_at) OR last_at<=first_at OR NOT grants @> ARRAY['core'] OR
     NOT grants <@ ARRAY['core','fees','attendance'] OR cardinality(grants)<>(SELECT count(DISTINCT v) FROM unnest(grants) v) THEN
    RAISE EXCEPTION 'Explicit, finite UTC-offset dates and a valid feature set are required';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM licensing_platform_owners p JOIN users u ON u.id=p.user_id WHERE p.user_id=actor AND u.status='ACTIVE') THEN
    RAISE EXCEPTION 'Explicit active platform owner was not found'; END IF;
  IF NOT EXISTS (SELECT 1 FROM tenants WHERE id=tenant AND slug=current_setting('licensing.slug') AND status='ACTIVE') THEN
    RAISE EXCEPTION 'Expected legacy tenant and exact slug do not match'; END IF;
  IF EXISTS (SELECT 1 FROM memberships WHERE tenant_id=tenant AND status='ACTIVE' AND role IS NULL) THEN
    RAISE EXCEPTION 'Resolve documented legacy roles for this tenant before formal cutover'; END IF;
  SELECT * INTO STRICT r FROM organization_licenses WHERE tenant_id=tenant FOR UPDATE;
  desired:=jsonb_build_object('startsAt',first_at,'endsAt',last_at,'features',grants,'plan','STANDARD','generation',1,'version',2);
  SELECT after_state INTO previous FROM organization_authorization_events WHERE tenant_id=tenant AND action='INITIAL_GRANT' AND
    actor_id=actor AND request_id=current_setting('licensing.request') AND result='SUCCESS';
  IF FOUND THEN
    IF previous<>desired THEN RAISE EXCEPTION 'Request ID already committed with different terms'; END IF;
    RETURN;
  END IF;
  IF r.control_state<>'OPEN' OR r.starts_at IS NOT NULL OR r.ends_at IS NOT NULL OR r.version<>1 OR r.generation<>1 THEN
    RAISE EXCEPTION 'Existing or historical authorization cannot be overwritten by initial provisioning'; END IF;
  UPDATE organization_licenses SET starts_at=first_at,ends_at=last_at,features=grants,version=2,updated_at=clock_timestamp() WHERE tenant_id=tenant;
  INSERT INTO organization_authorization_events(id,tenant_id,actor_id,action,result,request_id,reason,before_state,after_state)
    VALUES(gen_random_uuid(),tenant,actor,'INITIAL_GRANT','SUCCESS',current_setting('licensing.request'),'Explicit approved opening grant','{"status":"UNACTIVATED"}',desired);
END;
$op$;
COMMIT;
