-- Execute as the database owner after the nine reviewed Notion migrations.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';

DO $target$
BEGIN
  IF current_database() <> 'enhe_trial_a1485' THEN
    RAISE EXCEPTION 'Unexpected database for the Tongxin runtime privilege change';
  END IF;
END
$target$;

GRANT INSERT (tenant_id,id,name,status) ON public.campuses TO enhe_trial_app_a1485;
GRANT INSERT (tenant_id,membership_id,campus_id) ON public.membership_campuses TO enhe_trial_app_a1485;
GRANT SELECT (instructions), INSERT (instructions) ON public.work_tasks TO enhe_trial_app_a1485;
GRANT SELECT (issuance_id), INSERT (issuance_id) ON public.fee_documents TO enhe_trial_app_a1485;

GRANT SELECT, INSERT ON public.campus_introduction_revisions TO enhe_trial_app_a1485;
GRANT SELECT, INSERT,
  UPDATE (file_id,mime,size_bytes,checksum,encrypted_payload,credential_version,updated_by_membership_id,updated_at)
ON public.staff_credential_photos TO enhe_trial_app_a1485;
GRANT SELECT, INSERT, DELETE, UPDATE (asset_id) ON public.meal_plan_photos TO enhe_trial_app_a1485;
GRANT SELECT, INSERT, UPDATE (label,points,active,version,updated_by_membership_id,updated_at)
ON public.campus_point_options TO enhe_trial_app_a1485;
GRANT SELECT, INSERT ON public.campus_point_events, public.fee_issuances, public.fee_payment_confirmations
TO enhe_trial_app_a1485;
COMMIT;
