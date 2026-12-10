BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';

CREATE TABLE public.campus_introduction_revisions (
  tenant_id uuid NOT NULL,
  campus_id uuid NOT NULL,
  version integer NOT NULL CHECK (version > 0),
  action varchar(10) NOT NULL CHECK (action IN ('SAVE', 'PUBLISH', 'UNPUBLISH')),
  description varchar(800) NOT NULL CHECK (length(btrim(description)) > 0),
  photo_asset_id uuid NOT NULL,
  actor_membership_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, campus_id, version),
  FOREIGN KEY (tenant_id, campus_id) REFERENCES public.campuses(tenant_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (tenant_id, campus_id, photo_asset_id) REFERENCES public.campus_media_assets(tenant_id, campus_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (tenant_id, actor_membership_id, campus_id) REFERENCES public.membership_campuses(tenant_id, membership_id, campus_id) ON DELETE RESTRICT
);

CREATE INDEX campus_introduction_public_revision_idx
  ON public.campus_introduction_revisions (tenant_id, campus_id, version DESC)
  WHERE action IN ('PUBLISH', 'UNPUBLISH');

CREATE OR REPLACE FUNCTION public.reject_campus_introduction_revision_mutation() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Campus introduction history is append-only';
END;
$$;
CREATE TRIGGER campus_introduction_append_only
  BEFORE UPDATE OR DELETE ON public.campus_introduction_revisions
  FOR EACH ROW EXECUTE FUNCTION public.reject_campus_introduction_revision_mutation();
COMMIT;
