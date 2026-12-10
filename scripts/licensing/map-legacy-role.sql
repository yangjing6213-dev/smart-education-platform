\set ON_ERROR_STOP on
-- Use only with a verified mapping of the existing account, membership, organization and role.
BEGIN;
SET LOCAL search_path=pg_catalog,public;
SELECT set_config('licensing.tenant',(:'tenant_id')::uuid::text,true) AS tenant,
       set_config('licensing.member',(:'membership_id')::uuid::text,true) AS membership,
       set_config('licensing.actor',(:'user_id')::uuid::text,true) AS actor,
       set_config('licensing.owner',(:'owner_id')::uuid::text,true) AS owner,
       set_config('licensing.request',(:'request_id')::uuid::text,true) AS request,
       set_config('licensing.role',:'verified_role',true) AS role \gset
DO $mapping$
DECLARE org uuid:=current_setting('licensing.tenant')::uuid; member uuid:=current_setting('licensing.member')::uuid;
  subject uuid:=current_setting('licensing.actor')::uuid; owner_id uuid:=current_setting('licensing.owner')::uuid;
  desired text:=current_setting('licensing.role'); existing text;
BEGIN
  IF desired NOT IN ('INSTITUTION_ADMIN','STAFF','GUARDIAN') THEN RAISE EXCEPTION 'Unsupported verified role'; END IF;
  IF NOT EXISTS(SELECT FROM licensing_platform_owners p JOIN users u ON u.id=p.user_id WHERE p.user_id=owner_id AND u.status='ACTIVE') THEN
    RAISE EXCEPTION 'Explicit active platform owner was not found'; END IF;
  SELECT role INTO STRICT existing FROM memberships WHERE tenant_id=org AND id=member AND user_id=subject AND status='ACTIVE' FOR UPDATE;
  IF existing=desired THEN RETURN; END IF;
  IF existing IS NOT NULL THEN RAISE EXCEPTION 'A persisted role already exists and cannot be replaced by this mapping'; END IF;
  UPDATE memberships SET role=desired,version=version+1,updated_at=clock_timestamp() WHERE tenant_id=org AND id=member;
  INSERT INTO organization_authorization_events(id,tenant_id,actor_id,action,result,request_id,reason,after_state)
    VALUES(gen_random_uuid(),org,owner_id,'LEGACY_ROLE_MAPPED','SUCCESS',current_setting('licensing.request'),'Verified offline role mapping',
      jsonb_build_object('membershipId',member,'role',desired));
END;
$mapping$;
COMMIT;
