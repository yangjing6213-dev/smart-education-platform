-- Execute with 202612110001_campus_files on the existing website application role.
BEGIN;
REVOKE ALL PRIVILEGES ON TABLE public.campus_files, public.campus_file_parts
FROM PUBLIC, enhe_trial_app_a1485;

GRANT SELECT,
      INSERT (tenant_id, campus_id, id, folder, filename, title, size_bytes, created_by, updated_by, replacement_of, replacement_version),
      UPDATE (title, description, mime, received_bytes, state, version, updated_by, updated_at)
ON public.campus_files TO enhe_trial_app_a1485;

GRANT SELECT (tenant_id, campus_id, file_id, part_number, checksum, encrypted_payload),
      INSERT (tenant_id, campus_id, file_id, part_number, checksum, encrypted_payload),
      DELETE
ON public.campus_file_parts TO enhe_trial_app_a1485;
COMMIT;
