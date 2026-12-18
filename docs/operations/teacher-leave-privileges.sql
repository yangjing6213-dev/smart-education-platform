-- Run as owner after creating teacher_leave_requests.
BEGIN;
REVOKE ALL PRIVILEGES ON TABLE public.teacher_leave_requests
  FROM PUBLIC, enhe_trial_app_a1485;
GRANT SELECT (id, tenant_id, campus_id, teacher_id, start_at, end_at, reason,
              status, review_reason, created_at, reviewed_at),
      INSERT (tenant_id, campus_id, teacher_id, start_at, end_at, reason),
      UPDATE (status, review_reason, reviewer_id, reviewed_at)
ON public.teacher_leave_requests TO enhe_trial_app_a1485;
COMMIT;
