BEGIN;
-- The API reads opening totals and effective balances. Maintenance writes run as the database owner.
GRANT SELECT ON public.campus_point_opening_totals, public.campus_point_totals TO enhe_trial_app_a1485;
COMMIT;
