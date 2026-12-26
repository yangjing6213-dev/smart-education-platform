-- Run after the column migration. Existing table privileges satisfy these checks.
DO $$
DECLARE action text;
BEGIN
  FOREACH action IN ARRAY ARRAY['SELECT','INSERT','UPDATE'] LOOP
    IF NOT has_column_privilege('enhe_trial_app_a1485','public.supply_requests','purchase_amount_cents',action) THEN
      EXECUTE format('GRANT %s (purchase_amount_cents) ON public.supply_requests TO enhe_trial_app_a1485', action);
    END IF;
  END LOOP;
END $$;
