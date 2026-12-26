CREATE TABLE staff_library_campus_files (
  tenant_id uuid NOT NULL,
  campus_id uuid NOT NULL,
  item_id uuid NOT NULL,
  file_id uuid NOT NULL,
  published_at timestamptz NOT NULL DEFAULT transaction_timestamp(),
  PRIMARY KEY (tenant_id, campus_id, item_id, file_id),
  FOREIGN KEY (tenant_id, campus_id, item_id) REFERENCES staff_library_items(tenant_id, campus_id, id) ON DELETE CASCADE,
  FOREIGN KEY (tenant_id, campus_id, file_id) REFERENCES campus_files(tenant_id, campus_id, id) ON DELETE CASCADE
);
CREATE INDEX staff_library_campus_files_by_file ON staff_library_campus_files(tenant_id, campus_id, file_id);
