\set ON_ERROR_STOP on
-- Explicit offline provisioning for an existing active global login. No membership or tenant is created.
BEGIN;
SET LOCAL search_path=pg_catalog,public;
SELECT set_config('licensing.actor',(:'actor_id')::uuid::text,true) AS actor,
       set_config('licensing.request',(:'request_id')::uuid::text,true) AS request \gset
DO $op$
DECLARE actor uuid:=current_setting('licensing.actor')::uuid;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('licensing-owner:'||actor::text,0));
  IF NOT EXISTS (SELECT 1 FROM users u JOIN invite_auth_accounts a ON u.id=a.user_id WHERE u.id=actor AND u.status='ACTIVE') THEN
    RAISE EXCEPTION 'The specified existing active global login was not found';
  END IF;
  INSERT INTO licensing_platform_owners(user_id) VALUES(actor) ON CONFLICT DO NOTHING;
  IF FOUND THEN
    INSERT INTO organization_authorization_events(id,actor_id,action,result,request_id,reason)
      VALUES(gen_random_uuid(),actor,'BIND_OWNER','SUCCESS',current_setting('licensing.request'),'Explicit offline provisioning');
  END IF;
END;
$op$;
COMMIT;
