BEGIN;
GRANT UPDATE (status) ON public.campus_classes TO enhe_trial_app_a1485;
GRANT SELECT (voided_at), UPDATE (voided_at)
ON public.staff_credentials TO enhe_trial_app_a1485;
GRANT SELECT (archived_at), UPDATE (archived_at)
ON public.campus_point_options TO enhe_trial_app_a1485;
COMMIT;
