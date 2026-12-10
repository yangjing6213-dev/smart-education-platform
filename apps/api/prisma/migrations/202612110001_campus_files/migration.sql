BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';

CREATE TABLE public.campus_files (
  tenant_id uuid NOT NULL,
  campus_id uuid NOT NULL,
  id uuid NOT NULL,
  folder text NOT NULL CHECK (folder IN ('guides', 'resources')),
  filename varchar(180) NOT NULL,
  title varchar(180) NOT NULL,
  description varchar(500) NOT NULL DEFAULT '',
  mime varchar(48) NOT NULL DEFAULT 'application/octet-stream',
  size_bytes bigint NOT NULL CHECK (size_bytes BETWEEN 1 AND 9007199254740991),
  received_bytes bigint NOT NULL DEFAULT 0,
  state text NOT NULL DEFAULT 'UPLOADING' CHECK (state IN ('UPLOADING','READY','DELETED')),
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  replacement_of uuid,
  replacement_version integer CHECK (replacement_version > 0),
  CHECK ((replacement_of IS NULL) = (replacement_version IS NULL)),
  created_by uuid NOT NULL,
  updated_by uuid NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (tenant_id, campus_id, id),
  CHECK (received_bytes BETWEEN 0 AND size_bytes),
  CHECK (state <> 'READY' OR received_bytes = size_bytes),
  FOREIGN KEY (tenant_id, campus_id) REFERENCES public.campuses(tenant_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (tenant_id, created_by, campus_id) REFERENCES public.membership_campuses(tenant_id, membership_id, campus_id) ON DELETE RESTRICT,
  FOREIGN KEY (tenant_id, updated_by, campus_id) REFERENCES public.membership_campuses(tenant_id, membership_id, campus_id) ON DELETE RESTRICT
);

CREATE INDEX campus_files_list_idx ON public.campus_files (tenant_id, campus_id, folder, state, updated_at DESC, id);

CREATE TABLE public.campus_file_parts (
  tenant_id uuid NOT NULL,
  campus_id uuid NOT NULL,
  file_id uuid NOT NULL,
  part_number bigint NOT NULL CHECK (part_number >= 0),
  checksum char(64) NOT NULL CHECK (checksum ~ '^[a-f0-9]{64}$'),
  encrypted_payload bytea NOT NULL CHECK (
    octet_length(encrypted_payload) BETWEEN 30 AND 524317 AND get_byte(encrypted_payload, 0) = 1
  ),
  PRIMARY KEY (tenant_id, campus_id, file_id, part_number),
  FOREIGN KEY (tenant_id, campus_id, file_id)
    REFERENCES public.campus_files(tenant_id, campus_id, id) ON DELETE RESTRICT
);

COMMIT;
