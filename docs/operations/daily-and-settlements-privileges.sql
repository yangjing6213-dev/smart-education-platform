-- Requires the covered class and fee settlement migrations. Existing table-level
-- privileges also satisfy the class column checks. Never grant history rewrites.
DO $grants$
DECLARE action text;
BEGIN
  FOREACH action IN ARRAY ARRAY['SELECT','INSERT','UPDATE'] LOOP
    IF NOT has_column_privilege('enhe_trial_app_a1485','public.staff_daily_reports','covered_class_refs', action) THEN
      EXECUTE format('GRANT %s (covered_class_refs) ON public.staff_daily_reports TO enhe_trial_app_a1485', action);
    END IF;
  END LOOP;
  -- This new table may inherit grants from the owner's default privileges.
  REVOKE ALL ON TABLE public.fee_settlement_events FROM PUBLIC, enhe_trial_app_a1485;
  GRANT SELECT, INSERT (tenant_id,campus_id,document_id,document_version,payment_id,actor_membership_id,action,reason)
    ON public.fee_settlement_events TO enhe_trial_app_a1485;
  IF NOT has_table_privilege('enhe_trial_app_a1485','public.fee_settlement_events','SELECT')
      OR has_table_privilege('enhe_trial_app_a1485','public.fee_settlement_events','INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
      OR EXISTS (
        SELECT FROM unnest(ARRAY['tenant_id','campus_id','document_id','document_version','payment_id','actor_membership_id','action','reason']) AS granted(col)
        WHERE NOT has_column_privilege('enhe_trial_app_a1485','public.fee_settlement_events',col,'INSERT')
      )
      OR has_any_column_privilege('enhe_trial_app_a1485','public.fee_settlement_events','UPDATE')
      OR has_column_privilege('enhe_trial_app_a1485','public.fee_settlement_events','occurred_at','INSERT') THEN
    RAISE EXCEPTION 'Unexpected settlement history grants';
  END IF;
END
$grants$;
