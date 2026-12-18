CREATE TABLE care_record_photos (
  tenant_id uuid NOT NULL,
  campus_id uuid NOT NULL,
  record_id uuid NOT NULL,
  checksum text NOT NULL CHECK (checksum ~ '^[a-f0-9]{64}$'),
  encrypted bytea NOT NULL CHECK (octet_length(encrypted) BETWEEN 30 AND 46109),
  PRIMARY KEY (tenant_id, campus_id, record_id),
  FOREIGN KEY (tenant_id, campus_id, record_id)
    REFERENCES care_records (tenant_id, campus_id, id) ON DELETE CASCADE
);
