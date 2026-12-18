-- Apply after 202612180001_supply_shared_options. Column grants also work on older restricted roles.
GRANT SELECT (custom_purpose), INSERT (custom_purpose), UPDATE (custom_purpose)
  ON public.supply_requests TO enhe_trial_app_a1485;
