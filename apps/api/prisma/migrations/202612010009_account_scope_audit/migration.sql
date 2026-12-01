SET lock_timeout = '5s';
CREATE TABLE campus_account_security_events (
 tenant_id uuid NOT NULL,campus_id uuid NOT NULL,id uuid NOT NULL,
 source varchar(24) NOT NULL CHECK(source IN ('MANAGED_ACCOUNT','IDENTITY_SECURITY','SESSION')),
 source_id uuid,subject_id uuid NOT NULL,actor_user_id uuid,
 action varchar(48) NOT NULL,outcome varchar(16) NOT NULL CHECK(outcome IN ('SUCCESS','FAILED')),
 version integer NOT NULL DEFAULT 1 CHECK(version=1),occurred_at timestamptz NOT NULL,
 PRIMARY KEY(tenant_id,campus_id,id),
 FOREIGN KEY(tenant_id,campus_id) REFERENCES campuses(tenant_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(subject_id) REFERENCES users(id) ON DELETE RESTRICT,
 FOREIGN KEY(actor_user_id) REFERENCES users(id) ON DELETE RESTRICT,
 CHECK((source='SESSION' AND source_id IS NULL) OR (source<>'SESSION' AND source_id IS NOT NULL))
);
CREATE UNIQUE INDEX campus_account_source_event_idx ON campus_account_security_events(tenant_id,campus_id,source,source_id) WHERE source_id IS NOT NULL;
CREATE INDEX campus_account_security_time_idx ON campus_account_security_events(tenant_id,campus_id,occurred_at DESC,id DESC);
CREATE TRIGGER campus_account_security_immutable BEFORE UPDATE OR DELETE ON campus_account_security_events FOR EACH ROW EXECUTE FUNCTION reject_campus_admin_event_mutation();

-- Snapshot scope only for new events. Existing events are deliberately not backfilled.
CREATE FUNCTION snapshot_managed_account_scope() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
 INSERT INTO public.campus_account_security_events(tenant_id,campus_id,id,source,source_id,subject_id,actor_user_id,action,outcome,occurred_at)
 SELECT NEW.tenant_id,sc.campus_id,gen_random_uuid(),'MANAGED_ACCOUNT',NEW.id,NEW.subject_user_id,NEW.actor_user_id,
   CASE NEW.action WHEN 'CREATED' THEN 'ACCOUNT_CREATED' WHEN 'SUSPENDED' THEN 'ACCOUNT_SUSPENDED' WHEN 'RESTORED' THEN 'ACCOUNT_RESTORED' ELSE 'ACCOUNT_CHANGED' END,'SUCCESS',NEW.created_at
 FROM (SELECT DISTINCT sc.campus_id FROM public.memberships sm JOIN public.membership_campuses sc ON sc.tenant_id=sm.tenant_id AND sc.membership_id=sm.id
 WHERE sm.tenant_id=NEW.tenant_id AND sm.user_id=NEW.subject_user_id AND sm.status IN ('ACTIVE','SUSPENDED')
 AND EXISTS(SELECT 1 FROM public.memberships am JOIN public.membership_campuses ac ON ac.tenant_id=am.tenant_id AND ac.membership_id=am.id WHERE am.tenant_id=NEW.tenant_id AND am.user_id=NEW.actor_user_id AND am.status='ACTIVE' AND am.role='INSTITUTION_ADMIN' AND ac.campus_id=sc.campus_id)) sc;
 RETURN NEW;
END$$;
CREATE TRIGGER managed_account_campus_snapshot AFTER INSERT ON managed_account_audit_events FOR EACH ROW EXECUTE FUNCTION snapshot_managed_account_scope();
CREATE FUNCTION snapshot_identity_security_scope() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
 INSERT INTO public.campus_account_security_events(tenant_id,campus_id,id,source,source_id,subject_id,actor_user_id,action,outcome,occurred_at)
 SELECT mc.tenant_id,mc.campus_id,gen_random_uuid(),'IDENTITY_SECURITY',NEW.id,NEW.user_id,
   CASE WHEN NEW.event_type='PROFILE_UPDATED' THEN NULL ELSE NEW.user_id END,
   CASE NEW.event_type WHEN 'PROFILE_UPDATED' THEN 'PROFILE_APPLIED' WHEN 'USERNAME_UPDATED' THEN 'USERNAME_UPDATED' WHEN 'PASSWORD_UPDATED' THEN 'PASSWORD_UPDATED' WHEN 'CREDENTIAL_REAUTH_FAILED' THEN 'CREDENTIAL_REAUTH_FAILED' WHEN 'LOGOUT_ALL' THEN 'LOGOUT_ALL' WHEN 'PROFILE_CHANGE_REQUESTED' THEN 'PROFILE_CHANGE_REQUESTED' WHEN 'PROFILE_CHANGE_REVIEWED' THEN 'PROFILE_CHANGE_REVIEWED' ELSE 'ACCOUNT_SECURITY_EVENT' END,
   CASE WHEN NEW.outcome='SUCCESS' THEN 'SUCCESS' ELSE 'FAILED' END,NEW.created_at
 FROM (SELECT DISTINCT mc.tenant_id,mc.campus_id FROM public.memberships m JOIN public.membership_campuses mc ON mc.tenant_id=m.tenant_id AND mc.membership_id=m.id WHERE m.user_id=NEW.user_id AND m.status IN ('ACTIVE','SUSPENDED')) mc;
 RETURN NEW;
END$$;
CREATE TRIGGER identity_security_campus_snapshot AFTER INSERT ON identity_security_events FOR EACH ROW EXECUTE FUNCTION snapshot_identity_security_scope();
CREATE FUNCTION snapshot_session_scope() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE actor uuid; at_time timestamptz; event_action text;
BEGIN
 IF TG_OP='INSERT' THEN actor:=NEW.user_id;at_time:=NEW.created_at;event_action:='SESSION_STARTED';ELSE actor:=OLD.user_id;at_time:=clock_timestamp();event_action:='SESSION_ENDED';END IF;
 INSERT INTO public.campus_account_security_events(tenant_id,campus_id,id,source,subject_id,actor_user_id,action,outcome,occurred_at)
 SELECT mc.tenant_id,mc.campus_id,gen_random_uuid(),'SESSION',actor,CASE WHEN TG_OP='INSERT' THEN actor ELSE NULL END,event_action,'SUCCESS',at_time
 FROM (SELECT DISTINCT mc.tenant_id,mc.campus_id FROM public.memberships m JOIN public.membership_campuses mc ON mc.tenant_id=m.tenant_id AND mc.membership_id=m.id WHERE m.user_id=actor AND m.status IN ('ACTIVE','SUSPENDED')) mc;
 IF TG_OP='INSERT' THEN RETURN NEW;ELSE RETURN OLD;END IF;
END$$;
CREATE TRIGGER invite_session_campus_snapshot AFTER INSERT OR DELETE ON invite_auth_sessions FOR EACH ROW EXECUTE FUNCTION snapshot_session_scope();
REVOKE ALL ON FUNCTION snapshot_managed_account_scope(),snapshot_identity_security_scope(),snapshot_session_scope() FROM PUBLIC;
