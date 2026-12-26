BEGIN;
SET LOCAL lock_timeout = '5s';

-- Only identifiers, authorization scope, state and time are retained. The source
-- record is rechecked on every read and its deletion removes all related events.
CREATE TABLE operational_message_events (
  tenant_id uuid NOT NULL,
  campus_id uuid NOT NULL,
  source varchar(24) NOT NULL CHECK (source IN ('TASK','NOTICE','HEALTH','BINDING_APPLICATION','PICKUP_AUTHORIZATION','LIBRARY')),
  entity_id uuid NOT NULL,
  version integer NOT NULL CHECK (version > 0),
  state varchar(32) NOT NULL,
  class_ref varchar(80),
  recipient_membership_id uuid,
  occurred_at timestamptz NOT NULL,
  PRIMARY KEY (tenant_id,campus_id,source,entity_id,version,state),
  FOREIGN KEY (tenant_id,campus_id) REFERENCES campuses(tenant_id,id) ON DELETE CASCADE
);
CREATE INDEX operational_message_scope_time ON operational_message_events(tenant_id,campus_id,source,occurred_at DESC);

-- The application can read this table but cannot write arbitrary source events.
CREATE FUNCTION record_operational_message() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE
  event_source text := TG_ARGV[0];
  old_class text;
  new_class text;
  old_member uuid;
  new_member uuid;
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM public.operational_message_events
      WHERE tenant_id=OLD.tenant_id AND campus_id=OLD.campus_id AND source=event_source AND entity_id=OLD.id;
    RETURN OLD;
  END IF;
  IF event_source IN ('TASK','NOTICE','LIBRARY') THEN
    new_class := NEW.class_ref;
    IF TG_OP='UPDATE' THEN old_class := OLD.class_ref; END IF;
  END IF;
  IF event_source='TASK' THEN
    new_member := NEW.assignee_membership_id;
    IF TG_OP='UPDATE' THEN old_member := OLD.assignee_membership_id; END IF;
  END IF;
  IF TG_OP='UPDATE' THEN
    IF (OLD.version,OLD.status) IS NOT DISTINCT FROM (NEW.version,NEW.status) THEN RETURN NEW; END IF;
    -- Preserve the actual stored state at rollout when its original time exists.
    IF event_source <> 'LIBRARY' THEN
      IF OLD.updated_at >= current_timestamp - interval '6 months' THEN
        INSERT INTO public.operational_message_events VALUES
          (OLD.tenant_id,OLD.campus_id,event_source,OLD.id,OLD.version,OLD.status::text,old_class,old_member,OLD.updated_at)
          ON CONFLICT DO NOTHING;
      END IF;
    END IF;
  END IF;
  INSERT INTO public.operational_message_events VALUES
    (NEW.tenant_id,NEW.campus_id,event_source,NEW.id,NEW.version,NEW.status::text,new_class,new_member,clock_timestamp())
    ON CONFLICT DO NOTHING;
  RETURN NEW;
END
$$;
REVOKE ALL ON FUNCTION record_operational_message() FROM PUBLIC;

CREATE TRIGGER work_task_message AFTER INSERT OR UPDATE OF version,status OR DELETE ON work_tasks
  FOR EACH ROW EXECUTE FUNCTION record_operational_message('TASK');
CREATE TRIGGER notice_message AFTER INSERT OR UPDATE OF version,status OR DELETE ON notices
  FOR EACH ROW EXECUTE FUNCTION record_operational_message('NOTICE');
CREATE TRIGGER health_incident_message AFTER INSERT OR UPDATE OF version,status OR DELETE ON health_incidents
  FOR EACH ROW EXECUTE FUNCTION record_operational_message('HEALTH');
CREATE TRIGGER binding_application_message AFTER INSERT OR UPDATE OF version,status OR DELETE ON binding_applications
  FOR EACH ROW EXECUTE FUNCTION record_operational_message('BINDING_APPLICATION');
CREATE TRIGGER pickup_authorization_message AFTER INSERT OR UPDATE OF version,status OR DELETE ON pickup_authorizations
  FOR EACH ROW EXECUTE FUNCTION record_operational_message('PICKUP_AUTHORIZATION');
CREATE TRIGGER staff_library_item_message AFTER INSERT OR UPDATE OF version,status OR DELETE ON staff_library_items
  FOR EACH ROW EXECUTE FUNCTION record_operational_message('LIBRARY');
COMMIT;
