BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';

CREATE TABLE public.staff_credential_photos (
  tenant_id uuid NOT NULL,
  campus_id uuid NOT NULL,
  credential_id uuid NOT NULL,
  file_id uuid NOT NULL,
  mime varchar(16) NOT NULL CHECK (mime IN ('image/png','image/jpeg','image/webp')),
  size_bytes integer NOT NULL CHECK (size_bytes BETWEEN 1 AND 3145728),
  checksum varchar(64) NOT NULL CHECK (checksum ~ '^[a-f0-9]{64}$'),
  encrypted_payload bytea NOT NULL,
  credential_version integer NOT NULL CHECK (credential_version > 1),
  updated_by_membership_id uuid NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id,campus_id,credential_id),
  CHECK (octet_length(encrypted_payload) = size_bytes + 29 AND get_byte(encrypted_payload,0) = 1),
  FOREIGN KEY (tenant_id,campus_id,credential_id) REFERENCES public.staff_credentials(tenant_id,campus_id,id) ON DELETE RESTRICT,
  FOREIGN KEY (tenant_id,updated_by_membership_id,campus_id) REFERENCES public.membership_campuses(tenant_id,membership_id,campus_id) ON DELETE RESTRICT
);
COMMIT;
