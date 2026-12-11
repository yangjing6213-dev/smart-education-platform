BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';

ALTER TABLE public.staff_credential_photos
  DROP CONSTRAINT staff_credential_photos_size_bytes_check,
  ADD CONSTRAINT staff_credential_photos_size_bytes_check CHECK (size_bytes BETWEEN 1 AND 10485760);

ALTER TABLE public.memberships ADD COLUMN staff_start_date date
  CHECK (staff_start_date BETWEEN DATE '1900-01-01' AND DATE '2099-12-31');

CREATE TABLE public.campus_point_event_corrections (
  tenant_id uuid NOT NULL,
  campus_id uuid NOT NULL,
  id uuid NOT NULL,
  event_id uuid NOT NULL,
  revision integer NOT NULL CHECK (revision > 0),
  points integer CHECK (points BETWEEN 1 AND 1000),
  actor_membership_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, campus_id, id),
  UNIQUE (tenant_id, campus_id, event_id, revision),
  FOREIGN KEY (tenant_id, campus_id, event_id)
    REFERENCES public.campus_point_events (tenant_id, campus_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (tenant_id, actor_membership_id, campus_id)
    REFERENCES public.membership_campuses (tenant_id, membership_id, campus_id) ON DELETE RESTRICT
);

CREATE TRIGGER campus_point_corrections_append_only
  BEFORE UPDATE OR DELETE ON public.campus_point_event_corrections
  FOR EACH ROW EXECUTE FUNCTION public.reject_campus_point_event_mutation();

CREATE VIEW public.campus_effective_point_events WITH (security_invoker = true) AS
SELECT e.tenant_id, e.campus_id, e.id, e.student_id, e.kind, e.label, e.created_at,
       coalesce(c.revision, 0) AS revision,
       CASE WHEN c.revision IS NULL THEN e.delta
         WHEN e.kind = 'AWARD' THEN c.points ELSE -c.points END AS delta
FROM public.campus_point_events e
LEFT JOIN LATERAL (
  SELECT revision, points FROM public.campus_point_event_corrections
  WHERE tenant_id = e.tenant_id AND campus_id = e.campus_id AND event_id = e.id
  ORDER BY revision DESC LIMIT 1
) c ON true
WHERE c.revision IS NULL OR c.points IS NOT NULL;

COMMIT;
