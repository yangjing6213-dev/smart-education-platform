SET lock_timeout = '5s';
SET statement_timeout = '30s';

ALTER TABLE public.managed_account_audit_events
  DROP CONSTRAINT managed_account_audit_events_action_check,
  ADD CONSTRAINT managed_account_audit_events_action_check
    CHECK (action IN ('CREATED', 'SUSPENDED', 'RESTORED', 'UPDATED', 'REVOKED'));
