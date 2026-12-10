BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';

CREATE TABLE public.campus_point_options (
  tenant_id uuid NOT NULL,
  campus_id uuid NOT NULL,
  id uuid NOT NULL,
  kind varchar(8) NOT NULL CHECK (kind IN ('AWARD','DEDUCT','REDEEM')),
  label varchar(80) NOT NULL CHECK (length(btrim(label)) > 0),
  points integer NOT NULL CHECK (points BETWEEN 1 AND 1000),
  active boolean NOT NULL,
  version integer NOT NULL CHECK (version > 0),
  updated_by_membership_id uuid NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id,campus_id,id),
  FOREIGN KEY (tenant_id,updated_by_membership_id,campus_id) REFERENCES public.membership_campuses(tenant_id,membership_id,campus_id) ON DELETE RESTRICT
);

CREATE TABLE public.campus_point_events (
  tenant_id uuid NOT NULL,
  campus_id uuid NOT NULL,
  id uuid NOT NULL,
  student_id uuid NOT NULL,
  option_id uuid NOT NULL,
  option_version integer NOT NULL CHECK (option_version > 0),
  kind varchar(8) NOT NULL CHECK (kind IN ('AWARD','DEDUCT','REDEEM')),
  label varchar(80) NOT NULL,
  delta integer NOT NULL CHECK (delta BETWEEN -1000 AND 1000),
  actor_membership_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id,campus_id,id),
  CHECK ((kind='AWARD' AND delta>0) OR (kind IN ('DEDUCT','REDEEM') AND delta<0)),
  FOREIGN KEY (tenant_id,campus_id,student_id) REFERENCES public.students(tenant_id,campus_id,id) ON DELETE RESTRICT,
  FOREIGN KEY (tenant_id,campus_id,option_id) REFERENCES public.campus_point_options(tenant_id,campus_id,id) ON DELETE RESTRICT,
  FOREIGN KEY (tenant_id,actor_membership_id,campus_id) REFERENCES public.membership_campuses(tenant_id,membership_id,campus_id) ON DELETE RESTRICT
);
CREATE INDEX campus_point_events_student_idx ON public.campus_point_events (tenant_id,campus_id,student_id);
CREATE INDEX campus_point_events_latest_idx ON public.campus_point_events (tenant_id,campus_id,created_at DESC,id);

CREATE FUNCTION public.reject_campus_point_event_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Campus point events are append-only';
END;
$$;
CREATE TRIGGER campus_points_append_only BEFORE UPDATE OR DELETE ON public.campus_point_events
  FOR EACH ROW EXECUTE FUNCTION public.reject_campus_point_event_mutation();
COMMIT;
