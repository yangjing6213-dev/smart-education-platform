-- Use the existing production application role. Review effective grants before commit.
GRANT SELECT (staff_start_date), UPDATE (staff_start_date)
  ON public.memberships TO enhe_trial_app_a1485;
REVOKE ALL ON public.campus_point_event_corrections FROM PUBLIC, enhe_trial_app_a1485;
GRANT SELECT, INSERT ON public.campus_point_event_corrections TO enhe_trial_app_a1485;
REVOKE ALL ON public.campus_effective_point_events FROM PUBLIC, enhe_trial_app_a1485;
GRANT SELECT ON public.campus_effective_point_events TO enhe_trial_app_a1485;
