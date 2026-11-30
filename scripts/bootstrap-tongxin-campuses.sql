
-- Execute only inside the reviewed one-shot transaction after the synthetic target identity checks.
-- The caller supplies verified tenant/owner UUIDs via SET LOCAL; no credentials are part of this file.
DO $a1652$
DECLARE
  target_tenant uuid := current_setting('tongxin.owner_tenant')::uuid;
  owner_actor uuid := current_setting('tongxin.owner_actor')::uuid;
  owner_member uuid;
  names text[];
BEGIN
  SELECT array_agg(name ORDER BY name) INTO names FROM public.campuses WHERE tenant_id=target_tenant;
  IF cardinality(names)<>3 OR NOT names @> ARRAY['同芯试用合成校区','合成试用校区 A1580','微信审核合成校区 A1580']::text[] THEN
    RAISE EXCEPTION 'CAMPUS_BOOTSTRAP_PRECONDITION';
  END IF;
  IF (SELECT count(*) FROM public.memberships WHERE tenant_id=target_tenant AND user_id=owner_actor AND status='ACTIVE' AND role='INSTITUTION_ADMIN')<>1 THEN
    RAISE EXCEPTION 'CAMPUS_OWNER_MEMBERSHIP_PRECONDITION';
  END IF;
  SELECT id INTO STRICT owner_member FROM public.memberships WHERE tenant_id=target_tenant AND user_id=owner_actor AND status='ACTIVE' AND role='INSTITUTION_ADMIN' FOR UPDATE;
  PERFORM 1 FROM public.campuses WHERE tenant_id=target_tenant FOR UPDATE;
  IF EXISTS(SELECT FROM public.campuses WHERE tenant_id=target_tenant AND status<>'ACTIVE') THEN
    RAISE EXCEPTION 'CAMPUS_STATUS_PRECONDITION';
  END IF;
  UPDATE public.campuses SET name=CASE name
      WHEN '同芯试用合成校区' THEN '四小校区'
      WHEN '合成试用校区 A1580' THEN '滨海校区'
      WHEN '微信审核合成校区 A1580' THEN '八小校区'
    END
    WHERE tenant_id=target_tenant;
  INSERT INTO public.campuses(tenant_id,id,name,status,created_at)
    VALUES(target_tenant,gen_random_uuid(),'五小校区','ACTIVE',now()),
          (target_tenant,gen_random_uuid(),'后港校区','ACTIVE',now());
  INSERT INTO public.membership_campuses(tenant_id,membership_id,campus_id)
    SELECT target_tenant,owner_member,id FROM public.campuses WHERE tenant_id=target_tenant
    ON CONFLICT(tenant_id,membership_id,campus_id) DO NOTHING;
  IF EXISTS(SELECT FROM public.students WHERE tenant_id=target_tenant AND (length(trim(class_ref))=0 OR length(class_ref)>80)) OR
     EXISTS(SELECT FROM public.membership_classes WHERE tenant_id=target_tenant AND (length(trim(class_ref))=0 OR length(class_ref)>80)) THEN
    RAISE EXCEPTION 'LEGACY_CLASS_REVIEW_REQUIRED';
  END IF;
  INSERT INTO public.campus_classes(tenant_id,campus_id,class_ref)
    SELECT tenant_id,campus_id,class_ref FROM public.students WHERE tenant_id=target_tenant
    UNION SELECT tenant_id,campus_id,class_ref FROM public.membership_classes WHERE tenant_id=target_tenant
    ON CONFLICT(tenant_id,campus_id,class_ref) DO NOTHING;
END $a1652$;
