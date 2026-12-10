BEGIN;
GRANT SELECT (teacher_attendance_default_from) ON public.campuses TO enhe_trial_app_a1485;
GRANT SELECT (schedule_override), INSERT (schedule_override)
ON public.teacher_attendance_exceptions TO enhe_trial_app_a1485;
COMMIT;
