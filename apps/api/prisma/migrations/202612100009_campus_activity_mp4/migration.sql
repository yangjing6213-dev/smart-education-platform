BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';
ALTER TABLE public.campus_media_assets DROP CONSTRAINT campus_media_assets_mime_check;
ALTER TABLE public.campus_media_assets ADD CONSTRAINT campus_media_assets_mime_check
  CHECK (mime IN ('image/png','image/jpeg','image/webp','application/pdf','video/mp4'));
COMMIT;
