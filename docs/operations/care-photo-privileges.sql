REVOKE ALL PRIVILEGES ON public.care_record_photos FROM PUBLIC, enhe_trial_app_a1485;
GRANT SELECT, INSERT, DELETE, UPDATE (checksum, encrypted)
  ON public.care_record_photos TO enhe_trial_app_a1485;
