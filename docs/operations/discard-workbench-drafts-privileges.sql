BEGIN;
GRANT SELECT (discarded_at), UPDATE (discarded_at)
ON public.staff_daily_reports, public.monthly_feedback_reports, public.child_monthly_reports
TO enhe_trial_app_a1485;
COMMIT;
