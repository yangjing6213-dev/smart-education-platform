-- Only the two optional fields on temporary pickup authorizations.
GRANT SELECT (delegate_name, delegate_relation), INSERT (delegate_name, delegate_relation)
ON TABLE public.pickup_authorizations TO enhe_trial_app_a1485;
