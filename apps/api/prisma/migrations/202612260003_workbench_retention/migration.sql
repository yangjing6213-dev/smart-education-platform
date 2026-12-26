BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';

-- A student's current balance and earned score survive expiry of old event details.
CREATE TABLE public.campus_point_opening_totals (
  tenant_id uuid NOT NULL,
  campus_id uuid NOT NULL,
  student_id uuid NOT NULL,
  score bigint NOT NULL,
  balance bigint NOT NULL,
  PRIMARY KEY (tenant_id, campus_id, student_id),
  FOREIGN KEY (tenant_id, campus_id, student_id)
    REFERENCES public.students(tenant_id, campus_id, id) ON DELETE RESTRICT
);

CREATE VIEW public.campus_point_totals WITH (security_invoker = true) AS
  SELECT tenant_id, campus_id, student_id, sum(score)::bigint AS score, sum(balance)::bigint AS balance
  FROM (
    SELECT tenant_id, campus_id, student_id, score, balance FROM public.campus_point_opening_totals
    UNION ALL
    SELECT tenant_id, campus_id, student_id,
           coalesce(sum(delta) FILTER (WHERE kind <> 'REDEEM'), 0) AS score, sum(delta) AS balance
      FROM public.campus_effective_point_events GROUP BY tenant_id, campus_id, student_id
  ) AS amounts
  GROUP BY tenant_id, campus_id, student_id;

-- Keep normal writes to historical ledgers append-only. The maintenance transaction
-- can expire only the rows it selected while running as the database owner.
CREATE FUNCTION public.enforce_workbench_history_retention()
RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog, pg_temp AS $guard$
DECLARE listed boolean;
BEGIN
  IF TG_OP = 'DELETE' AND current_user = session_user
     AND pg_has_role(session_user, 'pg_database_owner', 'USAGE')
     AND current_setting('student_care.retention_mode', true) = 'expire'
     AND to_regclass('pg_temp.retention_rows') IS NOT NULL THEN
    IF TG_LEVEL = 'ROW' THEN
      SELECT EXISTS (SELECT FROM pg_temp.retention_rows WHERE rel=TG_RELID AND pos=OLD.ctid) INTO listed;
      IF listed THEN RETURN OLD; END IF;
    ELSE
      SELECT EXISTS (SELECT FROM pg_temp.retention_rows WHERE rel=TG_RELID) INTO listed;
      IF listed THEN RETURN NULL; END IF;
    END IF;
  END IF;
  RAISE EXCEPTION USING ERRCODE=TG_ARGV[0], MESSAGE=TG_ARGV[1];
END
$guard$;
REVOKE ALL ON FUNCTION public.enforce_workbench_history_retention() FROM PUBLIC;

-- Preserve the trigger kind and SQLSTATE of each protected operation. Statement
-- guards retain their zero-row behavior, with an additional check on every row deleted.
DO $triggers$
DECLARE r record;
BEGIN
  FOR r IN SELECT * FROM (VALUES
    ('campus_account_security_events','campus_account_security_immutable','ROW','P0001','append-only operation history',false),
    ('campus_admin_operation_events','campus_admin_events_immutable','ROW','P0001','append-only operation history',false),
    ('campus_consent_reviews','campus_consent_reviews_immutable','ROW','P0001','append-only operation history',false),
    ('campus_content_events','campus_content_events_append_only','STATEMENT','42501','content events are append-only',true),
    ('campus_introduction_revisions','campus_introduction_append_only','ROW','P0001','Campus introduction history is append-only',false),
    ('campus_point_events','campus_points_append_only','ROW','P0001','Campus point events are append-only',false),
    ('campus_point_event_corrections','campus_point_corrections_append_only','ROW','P0001','Campus point events are append-only',false),
    ('fee_document_audit_events','fee_document_audit_events_append_only','ROW','55000','fee history is append-only',false),
    ('fee_ledger_entries','fee_ledger_entries_append_only','ROW','55000','fee history is append-only',false),
    ('fee_payment_confirmations','fee_confirmations_append_only','ROW','55000','fee history is append-only',false),
    ('guardian_relationship_audit_events','guardian_relationship_audit_events_append_only','STATEMENT','55000','guardian relationship audit events are append-only',true),
    ('institution_content_publication_events','institution_content_publication_events_append_only','ROW','P0001','institution content publication events are append-only',false),
    ('staff_daily_report_audit_events','staff_daily_report_audit_events_append_only','STATEMENT','55000','staff daily report audit events are append-only',true),
    ('student_transfer_audit_events','student_transfer_audit_append_only','STATEMENT','55000','student transfer audit events are append-only',false)
  ) AS g(tab,trig,lvl,err,message,also_truncate) LOOP
    IF NOT EXISTS (SELECT FROM pg_trigger WHERE tgrelid=format('public.%I',r.tab)::regclass AND tgname=r.trig AND NOT tgisinternal) THEN
      RAISE EXCEPTION 'Missing existing history guard on %',r.tab;
    END IF;
    EXECUTE format('CREATE OR REPLACE TRIGGER %I BEFORE UPDATE OR DELETE%s ON public.%I FOR EACH %s
      EXECUTE FUNCTION public.enforce_workbench_history_retention(%L,%L)',r.trig,
      CASE WHEN r.also_truncate THEN ' OR TRUNCATE' ELSE '' END,r.tab,r.lvl,r.err,r.message);
    IF r.lvl='STATEMENT' THEN
      EXECUTE format('CREATE TRIGGER workbench_expiration_row BEFORE DELETE ON public.%I FOR EACH ROW
        EXECUTE FUNCTION public.enforce_workbench_history_retention(%L,%L)',r.tab,r.err,r.message);
    END IF;
  END LOOP;
END
$triggers$;

COMMIT;
