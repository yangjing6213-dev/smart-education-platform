BEGIN;
-- A correction reverses an offline registration, never a transfer of money.
CREATE TABLE public.fee_settlement_events (
  tenant_id uuid NOT NULL,
  campus_id uuid NOT NULL,
  document_id uuid NOT NULL,
  document_version integer NOT NULL CHECK (document_version > 1),
  payment_id uuid NOT NULL,
  actor_membership_id uuid NOT NULL,
  action text NOT NULL CHECK (action IN ('SETTLED', 'CORRECTED')),
  reason text,
  occurred_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (tenant_id, campus_id, document_id, document_version),
  UNIQUE (tenant_id, campus_id, payment_id, action),
  CHECK ((action = 'SETTLED' AND reason IS NULL) OR
         (reason IS NOT NULL AND length(trim(reason)) BETWEEN 1 AND 120 AND reason !~ '[[:cntrl:]]')),
  FOREIGN KEY (tenant_id, campus_id, document_id)
    REFERENCES public.fee_documents(tenant_id, campus_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (tenant_id, campus_id, payment_id)
    REFERENCES public.fee_ledger_entries(tenant_id, campus_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (tenant_id, actor_membership_id, campus_id)
    REFERENCES public.membership_campuses(tenant_id, membership_id, campus_id) ON DELETE RESTRICT
);
CREATE TRIGGER fee_settlements_append_only BEFORE UPDATE OR DELETE ON public.fee_settlement_events
  FOR EACH ROW EXECUTE FUNCTION public.enforce_workbench_history_retention('55000','fee history is append-only');
CREATE TRIGGER fee_settlements_no_truncate BEFORE TRUNCATE ON public.fee_settlement_events
  FOR EACH STATEMENT EXECUTE FUNCTION public.reject_fee_history_mutation();
COMMIT;
