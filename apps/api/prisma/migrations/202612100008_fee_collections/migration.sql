BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';

CREATE TABLE public.fee_issuances (
  tenant_id uuid NOT NULL,
  campus_id uuid NOT NULL,
  id uuid NOT NULL,
  actor_membership_id uuid NOT NULL,
  request_hash text NOT NULL CHECK (request_hash ~ '^[0-9a-f]{64}$'),
  recipient_count integer NOT NULL CHECK (recipient_count BETWEEN 1 AND 200),
  qr_mime text CHECK (qr_mime IN ('image/png', 'image/jpeg')),
  qr_hash text CHECK (qr_hash ~ '^[0-9a-f]{64}$'),
  qr_encrypted bytea CHECK (octet_length(qr_encrypted) BETWEEN 30 AND 65565),
  created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (tenant_id,campus_id,id),
  FOREIGN KEY (tenant_id,actor_membership_id,campus_id)
    REFERENCES public.membership_campuses(tenant_id,membership_id,campus_id) ON DELETE RESTRICT,
  CHECK (num_nonnulls(qr_mime,qr_hash,qr_encrypted) IN (0,3))
);

ALTER TABLE public.fee_documents ADD COLUMN issuance_id uuid;
ALTER TABLE public.fee_documents ADD CONSTRAINT fee_documents_issuance_scope
  FOREIGN KEY (tenant_id,campus_id,issuance_id) REFERENCES public.fee_issuances(tenant_id,campus_id,id) ON DELETE RESTRICT;
CREATE INDEX fee_documents_issuance_idx ON public.fee_documents (tenant_id,campus_id,issuance_id) WHERE issuance_id IS NOT NULL;

CREATE TABLE public.fee_payment_confirmations (
  tenant_id uuid NOT NULL,
  campus_id uuid NOT NULL,
  document_id uuid NOT NULL,
  document_version integer NOT NULL CHECK (document_version > 0),
  relation_id uuid NOT NULL,
  confirmed_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (tenant_id,campus_id,document_id,document_version),
  FOREIGN KEY (tenant_id,campus_id,document_id)
    REFERENCES public.fee_documents(tenant_id,campus_id,id) ON DELETE RESTRICT,
  FOREIGN KEY (tenant_id,campus_id,relation_id)
    REFERENCES public.guardian_relationships(tenant_id,campus_id,id) ON DELETE RESTRICT
);
CREATE TRIGGER fee_confirmations_append_only
  BEFORE UPDATE OR DELETE ON public.fee_payment_confirmations
  FOR EACH ROW EXECUTE FUNCTION public.reject_fee_history_mutation();
CREATE TRIGGER fee_confirmations_no_truncate
  BEFORE TRUNCATE ON public.fee_payment_confirmations
  FOR EACH STATEMENT EXECUTE FUNCTION public.reject_fee_history_mutation();
COMMIT;
