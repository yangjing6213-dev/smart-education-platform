BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';

ALTER TABLE public.staff_daily_reports ADD COLUMN discarded_at timestamptz,
  ADD CONSTRAINT staff_daily_discard_draft CHECK (discarded_at IS NULL OR status IN ('DRAFT','RETURNED'));
ALTER TABLE public.monthly_feedback_reports ADD COLUMN discarded_at timestamptz,
  ADD CONSTRAINT class_monthly_discard_draft CHECK (discarded_at IS NULL OR status IN ('DRAFT','RETURNED'));
ALTER TABLE public.child_monthly_reports ADD COLUMN discarded_at timestamptz,
  ADD CONSTRAINT child_monthly_discard_draft CHECK (discarded_at IS NULL OR (status IN ('DRAFT','RETURNED') AND publication_version = 0));

DROP INDEX public.staff_daily_reports_tenant_id_campus_id_created_by_membersh_key;
DROP INDEX public.monthly_feedback_reports_tenant_id_campus_id_class_ref_month_key;
DROP INDEX public.child_monthly_student_month_key;

CREATE UNIQUE INDEX staff_daily_active_draft_date_key
  ON public.staff_daily_reports(tenant_id,campus_id,created_by_membership_id,date) WHERE discarded_at IS NULL;
CREATE UNIQUE INDEX class_monthly_active_period_key
  ON public.monthly_feedback_reports(tenant_id,campus_id,class_ref,month) WHERE discarded_at IS NULL;
CREATE UNIQUE INDEX child_monthly_active_period_key
  ON public.child_monthly_reports(tenant_id,campus_id,student_id,month) WHERE discarded_at IS NULL;

COMMIT;
