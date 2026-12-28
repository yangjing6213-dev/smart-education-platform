\set ON_ERROR_STOP on
\if :{?apply_retention}
\else
  \set apply_retention false
\endif

BEGIN;
SET LOCAL TIME ZONE 'Asia/Shanghai';
SET LOCAL search_path TO pg_catalog, pg_temp;
SET LOCAL lock_timeout = '4s';
SET LOCAL statement_timeout = '180s';

-- Temporary row addresses are valid only in this snapshot. No business IDs are logged.
\if :apply_retention
  \if :{?expected_database}
    SELECT current_database() = :'expected_database' AND pg_has_role(session_user, 'pg_database_owner', 'USAGE') AND current_user=session_user AS allowed_database \gset
    \if :allowed_database
    \else
      DO $$BEGIN RAISE EXCEPTION 'Database name or retention operator does not match'; END$$;
    \endif
  \else
    DO $$BEGIN RAISE EXCEPTION 'The target database must be named explicitly'; END$$;
  \endif
\endif
CREATE TEMP TABLE retention_rows (
  rel oid NOT NULL, pos tid NOT NULL, horizon interval NOT NULL, PRIMARY KEY (rel,pos)
) ON COMMIT DROP;
CREATE TEMP TABLE retention_families (
  rel regclass PRIMARY KEY, horizon interval NOT NULL, closed_when text NOT NULL, completed_at text NOT NULL
) ON COMMIT DROP;
CREATE TEMP TABLE retention_owners (child regclass, parent regclass, PRIMARY KEY (child,parent)) ON COMMIT DROP;
CREATE TEMP TABLE retention_edges (
  child regclass, parent regclass, matches text NOT NULL, owned boolean NOT NULL
) ON COMMIT DROP;

-- Favorites remain available while the publication is readable. An expired or
-- withdrawn item and its obsolete favorites share the last known closure time.
CREATE TEMP VIEW closed_library_items AS
SELECT i.tenant_id,i.campus_id,i.id,
       CASE WHEN i.status='REVOKED' THEN coalesce(history.latest,(i.expires_on+1)::timestamptz)
            ELSE greatest((i.expires_on+1)::timestamptz,history.latest) END AS closed_at
FROM public.staff_library_items i
CROSS JOIN LATERAL (SELECT greatest(
  (SELECT max(e.occurred_at) FROM public.operational_message_events e
   WHERE (e.tenant_id,e.campus_id,e.entity_id)=(i.tenant_id,i.campus_id,i.id) AND e.source='LIBRARY'),
  (SELECT max(e.occurred_at) FROM public.campus_content_events e
   WHERE (e.tenant_id,e.campus_id,e.library_id)=(i.tenant_id,i.campus_id,i.id))) AS latest) history
WHERE i.status='REVOKED' OR i.expires_on<current_date;

CREATE TEMP VIEW withdrawn_publications AS
SELECT tenant_id,campus_id,id,'ACTIVITY'::text AS kind,updated_at AS withdrawn_at
FROM public.campus_activities WHERE status='UNPUBLISHED'
UNION ALL
SELECT tenant_id,campus_id,id,'CAROUSEL',updated_at
FROM public.campus_home_galleries WHERE status='UNPUBLISHED';

INSERT INTO retention_families VALUES
('public.attendance_records', '6 months', $$r.status IN ('DEPARTED','NOT_ARRIVED')$$, $$greatest(r.service_date,r.updated_at)$$),
('public.attendance_corrections','6 months', $$r.status IN ('APPROVED','RETURNED')$$, $$greatest(r.service_date,r.updated_at,r.reviewed_at)$$),
('public.leave_requests','6 months', $$r.status IN ('CONFIRMED','WITHDRAWN')$$, $$greatest(r.end_date,r.updated_at)$$),
('public.pickup_authorizations','6 months', $$r.status='REVOKED' OR (r.status='ACTIVE' AND r.end_date<current_date)$$, $$greatest(r.end_date,r.updated_at)$$),
('public.pickup_credentials','6 months', $$r.expires_at<current_timestamp$$, $$greatest(r.expires_at,r.consumed_at,r.invalidated_at)$$),
('public.pickup_records','6 months', $$r.status='COMPLETED'$$, $$greatest(r.service_date,r.occurred_at)$$),
('public.pickup_exceptions','6 months', $$r.status='RESOLVED'$$, $$greatest(r.date,r.reviewed_at)$$),
('public.teacher_attendance_facts','6 months','true', $$greatest(r.day,r.original_at)$$),
('public.teacher_attendance_corrections','6 months', $$r.status IN ('APPROVED','RETURNED')$$, $$greatest(r.day,r.reviewed_at)$$),
('public.teacher_attendance_exceptions','6 months','true', $$greatest(r.day,r.created_at)$$),
('public.teacher_leave_requests','6 months', $$r.status IN ('APPROVED','RETURNED')$$, $$greatest(r.end_at,r.reviewed_at)$$),
('public.health_incidents','6 months',
 $$r.status IN ('REVOKED','WITHDRAWN') OR (r.status='PUBLISHED' AND (
   EXISTS (SELECT FROM public.health_incident_receipts q WHERE
     (q.tenant_id,q.campus_id,q.incident_id,q.version)=(r.tenant_id,r.campus_id,r.id,r.version)
     AND q.status='ACKNOWLEDGED')
   OR EXISTS (SELECT FROM public.guardian_relationships g WHERE
     (g.tenant_id,g.campus_id,g.id,g.student_id,g.guardian_user_id)=
     (r.tenant_id,r.campus_id,r.guardian_relationship_id,r.student_id,r.guardian_user_id)
     AND (g.status<>'ACTIVE' OR g.version<>r.guardian_relationship_version))))$$,
 $$greatest(r.updated_at,(SELECT greatest(g.updated_at,g.released_at) FROM public.guardian_relationships g WHERE
     (g.tenant_id,g.campus_id,g.id)=(r.tenant_id,r.campus_id,r.guardian_relationship_id)
     AND r.status='PUBLISHED' AND (g.status<>'ACTIVE' OR g.version<>r.guardian_relationship_version)))$$),
('public.care_records','6 months', $$r.status='CANCELLED' OR (r.status='CONFIRMED' AND r.published)$$, $$greatest(r.service_date,r.updated_at)$$),
-- Notices resolve their audience from approved, active relationships and each student's current class.
-- A suspended login can be restored. Do not use it to close a family's outstanding confirmation.
-- With no historical audience snapshot, keep a published version with no acknowledgment.
('public.notices','6 months',
 $$r.status='REVOKED' OR (r.status='PUBLISHED' AND EXISTS (
   SELECT FROM public.notice_receipts q WHERE
     (q.tenant_id,q.campus_id,q.notice_id,q.version)=(r.tenant_id,r.campus_id,r.id,r.version)
     AND q.status='ACKNOWLEDGED'
 ) AND NOT EXISTS (
   SELECT FROM public.guardian_relationships g
   JOIN public.binding_applications b ON (b.tenant_id,b.campus_id,b.id)=(g.tenant_id,g.campus_id,g.binding_application_id)
   JOIN public.students s ON (s.tenant_id,s.campus_id,s.id)=(g.tenant_id,g.campus_id,g.student_id)
   WHERE (g.tenant_id,g.campus_id)=(r.tenant_id,r.campus_id) AND g.status='ACTIVE' AND b.status='APPROVED'
     AND (r.target='INSTITUTION' OR s.class_ref=r.class_ref) AND NOT EXISTS (
       SELECT FROM public.notice_receipts q WHERE
         (q.tenant_id,q.campus_id,q.notice_id,q.version,q.guardian_user_id)=
         (r.tenant_id,r.campus_id,r.id,r.version,g.guardian_user_id) AND q.status='ACKNOWLEDGED'
     )
 ))$$, $$greatest(r.updated_at,r.published_at,r.revoked_at)$$),
('public.meal_plans','6 months', $$r.publish_status IN ('PUBLISHED','UNPUBLISHED')$$, $$greatest(r.service_date,r.updated_at)$$),
('public.growth_trail_notes','6 months','true', $$greatest(r.day,r.published_at,r.updated_at)$$),
('public.growth_trail_events','6 months', $$NOT EXISTS (SELECT 1 FROM public.growth_trail_notes n WHERE (n.tenant_id,n.campus_id,n.id)=(r.tenant_id,r.campus_id,r.note_id))$$, $$r.created_at$$),
('public.growth_trail_media','6 months', $$r.note_id IS NULL$$, $$r.updated_at$$),
('public.staff_daily_reports','6 months', $$r.status='CONFIRMED' OR r.discarded_at IS NOT NULL$$, $$greatest(r.date,r.updated_at,r.discarded_at)$$),
('public.monthly_feedback_reports','6 months', $$r.status='PUBLISHED' OR r.discarded_at IS NOT NULL$$, $$greatest(r.updated_at,r.discarded_at)$$),
('public.child_monthly_reports','6 months', $$r.status='PUBLISHED' OR r.discarded_at IS NOT NULL$$, $$greatest(r.updated_at,r.discarded_at)$$),
('public.supply_requests','6 months', $$r.status IN ('CLAIMED','CANCELLED','OUT_OF_STOCK')$$, $$r.updated_at$$),
('public.work_tasks','6 months', $$r.status IN ('CHECKED','CANCELLED')$$, $$greatest(r.due_date,r.updated_at)$$),
('public.student_transfer_requests','6 months', $$r.status IN ('APPROVED','REJECTED')$$, $$r.reviewed_at$$),
('public.binding_applications','6 months', $$r.status IN ('APPROVED','REJECTED','WITHDRAWN','EXPIRED')$$, $$r.updated_at$$),
('public.user_profile_change_requests','6 months', $$r.status IN ('APPROVED','REJECTED')$$, $$r.reviewed_at$$),
('public.parent_learning_sessions','6 months', $$r.status IN ('COMPLETED','CLOSED','EXPIRED')$$, $$greatest(r.ended_at,r.ends_at,r.updated_at)$$),
('public.parent_learning_summary_snapshots','6 months', $$r.reviewed_at IS NOT NULL$$, $$greatest(r.summary_date,r.reviewed_at,r.updated_at)$$),
('public.learning_review_history','6 months','true', $$r.summary_date$$),
('public.parent_learning_contact_intents','6 months', $$EXISTS (SELECT 1 FROM public.learning_contact_completions c WHERE (c.tenant_id,c.campus_id,c.student_id,c.intent_id)=(r.tenant_id,r.campus_id,r.student_id,r.id))$$, $$(SELECT max(c.completed_at) FROM public.learning_contact_completions c WHERE (c.tenant_id,c.campus_id,c.student_id,c.intent_id)=(r.tenant_id,r.campus_id,r.student_id,r.id))$$),
('public.campus_privacy_requests','6 months', $$r.status IN ('RESPONDED','WITHDRAWN')$$, $$r.updated_at$$),
('public.campus_staff_operations','6 months', $$r.status IN ('CLOSED','REVIEWED','CONFIRMED')$$, $$r.updated_at$$),
('public.web_contact_inbox','6 months', $$r.status='CLOSED'$$, $$greatest(r.received_at,(SELECT max(e.created_at) FROM public.web_contact_events e WHERE (e.tenant_id,e.campus_id,e.message_id)=(r.tenant_id,r.campus_id,r.id)))$$),
('public.web_parent_reviews','6 months', $$r.status IN ('REJECTED','WITHDRAWN') OR (r.status='APPROVED' AND NOT r.featured)$$, $$r.updated_at$$),
('public.campus_point_events','6 months','true', $$r.created_at$$),
('public.staff_credentials','6 months', $$r.voided_at IS NOT NULL$$, $$greatest(r.voided_at,r.updated_at)$$),
('public.platform_support_cases','6 months', $$r.status='CLOSED'$$, $$r.updated_at$$),
('public.campus_activities','6 months', $$r.status='UNPUBLISHED'$$, $$r.updated_at$$),
('public.campus_home_galleries','6 months', $$r.status='UNPUBLISHED'$$, $$r.updated_at$$),
('public.web_teacher_profiles','6 months', $$r.status='ARCHIVED'$$, $$r.updated_at$$),
('public.campus_media_assets','6 months', $$r.state IN ('ARCHIVED','REVOKED','DELETED')$$, $$r.updated_at$$),
('public.campus_files','6 months', $$r.state='DELETED'$$, $$r.updated_at$$),
('public.institution_content_records','6 months', $$r.status IN ('ARCHIVED','UNPUBLISHED')$$, $$r.updated_at$$),
('public.staff_library_items','6 months', $$r.status='REVOKED' OR r.expires_on<current_date$$,
 $$(SELECT c.closed_at FROM closed_library_items c WHERE (c.tenant_id,c.campus_id,c.id)=(r.tenant_id,r.campus_id,r.id))$$),
('public.staff_library_activity','6 months',
 $$NOT r.favorite OR EXISTS (SELECT FROM closed_library_items c
     WHERE (c.tenant_id,c.campus_id,c.id)=(r.tenant_id,r.campus_id,r.item_id))$$,
 $$greatest(r.last_used_at,(SELECT c.closed_at FROM closed_library_items c
     WHERE (c.tenant_id,c.campus_id,c.id)=(r.tenant_id,r.campus_id,r.item_id)))$$),
('public.fee_documents','1 year',
 $$(r.status IN ('PAID','VOIDED','REVOKED','EXPIRED') OR (r.status='AVAILABLE' AND r.valid_to<current_date)) AND (
   SELECT coalesce(sum(e.amount_minor) FILTER (WHERE e.entry_type='CHARGE'),
                   CASE WHEN r.status='PAID' OR (r.status IN ('EXPIRED','AVAILABLE') AND r.document_type IN ('BILL','FEE_ITEM'))
                        THEN coalesce(r.amount_minor,0) ELSE 0 END)
        + coalesce(sum(e.amount_minor) FILTER (WHERE e.entry_type='REFUND'),0)
        = coalesce(sum(e.amount_minor) FILTER (WHERE e.entry_type='PAYMENT'),0)
   FROM public.fee_ledger_entries e
   WHERE (e.tenant_id,e.campus_id,e.document_id)=(r.tenant_id,r.campus_id,r.id)
     AND NOT EXISTS (SELECT FROM public.fee_settlement_events c
       WHERE (c.tenant_id,c.campus_id,c.document_id,c.payment_id)=(e.tenant_id,e.campus_id,e.document_id,e.id)
       AND c.action='CORRECTED'))$$,
 $$greatest(r.updated_at,r.valid_to+1)$$),
('public.fee_issuances','1 year','true', $$r.created_at$$),
('public.operational_message_events','6 months','true', $$r.occurred_at$$),
('public.campus_directory_events','6 months','true', $$r.occurred_at$$),
('public.campus_account_security_events','6 months','true', $$r.occurred_at$$),
('public.campus_admin_operation_events','6 months', $$r.domain NOT IN ('PRIVACY','STAFF_OPERATIONS')$$, $$r.occurred_at$$),
('public.web_community_events','6 months', $$r.kind='TEACHER'$$, $$r.occurred_at$$),
('public.campus_introduction_revisions','6 months', $$EXISTS (SELECT FROM public.campus_introduction_revisions n WHERE (n.tenant_id,n.campus_id)=(r.tenant_id,r.campus_id) AND n.version>r.version)$$, $$r.created_at$$),
('public.campus_consent_reviews','6 months', $$EXISTS (SELECT FROM public.campus_consent_reviews n WHERE (n.tenant_id,n.campus_id,n.consent_id)=(r.tenant_id,r.campus_id,r.consent_id) AND n.version>r.version)$$, $$r.occurred_at$$),
('public.campus_content_events','6 months',
 $$r.public_snapshot IS NULL OR EXISTS (
   SELECT FROM public.campus_content_events n WHERE (n.tenant_id,n.campus_id,n.kind,n.subject_id)=
     (r.tenant_id,r.campus_id,r.kind,r.subject_id) AND n.public_snapshot IS NOT NULL AND n.record_version>r.record_version
 ) OR EXISTS (SELECT FROM withdrawn_publications w WHERE
   (w.tenant_id,w.campus_id,w.kind,w.id)=(r.tenant_id,r.campus_id,r.kind,r.subject_id))$$,
 $$greatest(r.occurred_at,(SELECT w.withdrawn_at FROM withdrawn_publications w WHERE
   (w.tenant_id,w.campus_id,w.kind,w.id)=(r.tenant_id,r.campus_id,r.kind,r.subject_id)))$$),
('public.institution_content_publication_events','6 months', $$EXISTS (SELECT FROM public.institution_content_publication_events n WHERE (n.tenant_id,n.campus_id,n.content_id)=(r.tenant_id,r.campus_id,r.content_id) AND n.resulting_version>r.resulting_version)$$, $$r.occurred_at$$),
('public.guardian_relationship_audit_events','6 months', $$EXISTS (SELECT FROM public.guardian_relationship_audit_events n WHERE (n.tenant_id,n.campus_id,n.guardian_relationship_id)=(r.tenant_id,r.campus_id,r.guardian_relationship_id) AND n.relationship_version>r.relationship_version)$$, $$r.occurred_at$$);

-- Details inherit the lifetime of their owner. A newer event/receipt preserves the whole record.
INSERT INTO retention_owners VALUES
('public.attendance_record_revisions','public.attendance_records'),
('public.leave_request_revisions','public.leave_requests'),
('public.pickup_exception_events','public.pickup_exceptions'),
('public.health_incident_receipts','public.health_incidents'),
('public.care_record_revisions','public.care_records'),
('public.care_record_photos','public.care_records'),
('public.care_record_receipts','public.care_records'),
('public.care_record_audit_events','public.care_records'),
('public.care_record_attendance_sources','public.care_records'),
('public.care_record_meal_plan_sources','public.care_records'),
('public.care_record_pickup_record_sources','public.care_records'),
('public.notice_receipts','public.notices'),
('public.meal_plan_items','public.meal_plans'),
('public.meal_plan_photos','public.meal_plans'),
('public.meal_publication_events','public.meal_plans'),
('public.growth_trail_audience','public.growth_trail_notes'),
('public.growth_trail_comments','public.growth_trail_notes'),
('public.growth_trail_feedback','public.growth_trail_notes'),
('public.growth_trail_media','public.growth_trail_notes'),
('public.growth_trail_parts','public.growth_trail_media'),
('public.campus_file_parts','public.campus_files'),
('public.campus_media_references','public.campus_activities'),
('public.campus_media_references','public.campus_home_galleries'),
('public.staff_library_campus_files','public.staff_library_items'),
('public.staff_daily_report_work_task_sources','public.staff_daily_reports'),
('public.staff_daily_report_attendance_sources','public.staff_daily_reports'),
('public.staff_daily_report_care_record_sources','public.staff_daily_reports'),
('public.staff_daily_report_pickup_record_sources','public.staff_daily_reports'),
('public.staff_daily_report_pickup_exception_sources','public.staff_daily_reports'),
('public.staff_daily_report_audit_events','public.staff_daily_reports'),
('public.child_monthly_events','public.child_monthly_reports'),
('public.child_monthly_receipts','public.child_monthly_reports'),
('public.monthly_feedback_events','public.monthly_feedback_reports'),
('public.supply_request_events','public.supply_requests'),
('public.student_transfer_audit_events','public.student_transfer_requests'),
('public.web_contact_events','public.web_contact_inbox'),
('public.campus_point_event_corrections','public.campus_point_events'),
('public.staff_credential_photos','public.staff_credentials'),
('public.staff_credential_events','public.staff_credentials'),
('public.fee_settlement_events','public.fee_documents'),
('public.fee_settlement_events','public.fee_ledger_entries'),
('public.fee_ledger_entries','public.fee_documents'),
('public.fee_document_audit_events','public.fee_documents'),
('public.fee_payment_confirmations','public.fee_documents');

-- Composite keys are taken from the database so tenant, campus and student references stay paired.
INSERT INTO retention_edges(child,parent,matches,owned)
SELECT fk.conrelid,fk.confrelid,
 (SELECT string_agg(format('c.%I = p.%I',ca.attname,pa.attname),' AND ' ORDER BY cols.i)
  FROM generate_subscripts(fk.conkey,1) cols(i)
  JOIN pg_attribute ca ON ca.attrelid=fk.conrelid AND ca.attnum=fk.conkey[cols.i]
  JOIN pg_attribute pa ON pa.attrelid=fk.confrelid AND pa.attnum=fk.confkey[cols.i]),
 EXISTS(SELECT FROM retention_owners o WHERE o.child=fk.conrelid AND o.parent=fk.confrelid)
FROM pg_constraint fk WHERE fk.contype='f' AND fk.connamespace='public'::regnamespace;

INSERT INTO retention_edges VALUES
('public.growth_trail_events','public.growth_trail_notes','(c.tenant_id,c.campus_id,c.note_id)=(p.tenant_id,p.campus_id,p.id)',true),
('public.learning_contact_completions','public.parent_learning_contact_intents','(c.tenant_id,c.campus_id,c.student_id,c.intent_id)=(p.tenant_id,p.campus_id,p.student_id,p.id)',true),
('public.campus_admin_operation_events','public.campus_privacy_requests', $$c.domain='PRIVACY' AND (c.tenant_id,c.campus_id,c.subject_id)=(p.tenant_id,p.campus_id,p.id)$$, true),
('public.campus_admin_operation_events','public.campus_staff_operations', $$c.domain='STAFF_OPERATIONS' AND (c.tenant_id,c.campus_id,c.subject_id)=(p.tenant_id,p.campus_id,p.id)$$, true),
('public.web_community_events','public.web_parent_reviews', $$c.kind='REVIEW' AND (c.tenant_id,c.campus_id,c.record_id)=(p.tenant_id,p.campus_id,p.id)$$, true);

-- A retained message still requires its source. Expire selected messages before
-- their source's delete trigger handles withdrawal.
INSERT INTO retention_edges
SELECT 'public.operational_message_events'::regclass,t::regclass,
 format('c.source=%L AND (c.tenant_id,c.campus_id,c.entity_id)=(p.tenant_id,p.campus_id,p.id)',kind),false
FROM (VALUES ('public.work_tasks','TASK'),('public.notices','NOTICE'),
             ('public.health_incidents','HEALTH'),('public.binding_applications','BINDING_APPLICATION'),
             ('public.pickup_authorizations','PICKUP_AUTHORIZATION'),('public.staff_library_items','LIBRARY')) AS targets(t,kind);

-- Monthly reports also reference their source records in JSON rather than through foreign keys.
INSERT INTO retention_edges
SELECT report::regclass,source::regclass,
 format('(c.tenant_id,c.campus_id)=(p.tenant_id,p.campus_id) AND c.sources @> jsonb_build_array(jsonb_build_object(''kind'',%L,''id'',p.id::text))',kind),false
FROM (VALUES ('public.child_monthly_reports'),('public.monthly_feedback_reports')) AS reports(report)
CROSS JOIN (VALUES ('public.care_records','GROWTH_RECORD'),('public.attendance_records','ATTENDANCE_OVERVIEW'),('public.staff_daily_reports','STAFF_DAILY')) AS sources(source,kind);

CREATE TEMP TABLE retention_detail_times(rel regclass PRIMARY KEY, latest text NOT NULL) ON COMMIT DROP;
INSERT INTO retention_detail_times VALUES
('public.attendance_record_revisions','c.updated_at'),('public.leave_request_revisions','c.updated_at'),
('public.pickup_exception_events','c.occurred_at'),('public.health_incident_receipts','c.updated_at'),
('public.care_record_revisions','c.updated_at'),('public.care_record_receipts','greatest(c.read_at,c.acknowledged_at)'),
('public.care_record_audit_events','c.occurred_at'),('public.notice_receipts','c.updated_at'),
('public.meal_publication_events','c.occurred_at'),('public.growth_trail_comments','c.created_at'),
('public.growth_trail_feedback','c.created_at'),('public.growth_trail_media','c.updated_at'),
('public.growth_trail_events','c.created_at'),('public.staff_daily_report_audit_events','c.occurred_at'),
('public.child_monthly_events','c.created_at'),('public.child_monthly_receipts','c.acknowledged_at'),
('public.monthly_feedback_events','c.created_at'),('public.supply_request_events','c.occurred_at'),
('public.student_transfer_audit_events','c.occurred_at'),('public.web_contact_events','c.created_at'),
('public.campus_point_event_corrections','c.created_at'),('public.staff_credential_events','c.occurred_at'),
('public.fee_settlement_events','c.occurred_at'),
('public.fee_ledger_entries','greatest(c.created_at,c.occurred_on)'),
('public.fee_document_audit_events','c.occurred_at'),('public.fee_payment_confirmations','c.confirmed_at'),
('public.learning_contact_completions','c.completed_at'),('public.web_community_events','c.occurred_at'),
('public.staff_library_campus_files','c.published_at'),
('public.campus_admin_operation_events','c.occurred_at');

\if :apply_retention
-- Hold writes only during a maintenance transaction. Acquire locks in a fixed order
-- before selecting business rows. Reads stay available, and busy tables cancel the run.
DO $locks$
DECLARE locked_table regclass;
BEGIN
  FOR locked_table IN WITH selected AS (
    SELECT rel::oid AS id FROM retention_families UNION SELECT child::oid FROM retention_edges WHERE owned
  ) SELECT id::regclass FROM (
    SELECT id FROM selected UNION SELECT e.child::oid FROM retention_edges e JOIN selected s ON s.id=e.parent
    UNION SELECT 'public.campus_point_opening_totals'::regclass::oid
    -- A concurrent change of class must not alter the notice audience during expiry.
    UNION SELECT 'public.students'::regclass::oid
  ) scope ORDER BY id LOOP
    EXECUTE format('LOCK TABLE %s IN SHARE ROW EXCLUSIVE MODE NOWAIT',locked_table);
  END LOOP;
END
$locks$;
\endif

-- Serialize scheduled runs. Concurrent business changes cause a rollback rather than a partial purge.
DO $plan$
DECLARE e record; f record; moves bigint; changed bigint;
BEGIN
  IF NOT pg_try_advisory_xact_lock(162411, 62412) THEN
    RAISE EXCEPTION 'Another record retention job is active';
  END IF;
  FOR f IN SELECT * FROM retention_families ORDER BY rel::text LOOP
    EXECUTE format('INSERT INTO retention_rows SELECT %L::regclass,r.ctid,$1 FROM %s r
      WHERE (%s) AND (%s)::timestamptz + $1 <= transaction_timestamp()',
      f.rel::text,f.rel,f.closed_when,f.completed_at) USING f.horizon;
  END LOOP;

  LOOP
    moves := 0;
    FOR e IN SELECT r.*,coalesce(t.latest,'NULL::timestamptz') AS latest
        FROM retention_edges r LEFT JOIN retention_detail_times t ON t.rel=r.child WHERE r.owned LOOP
      EXECUTE format('INSERT INTO retention_rows
        SELECT %L::regclass,c.ctid,x.horizon FROM %s p JOIN retention_rows x
        ON x.rel=%L::regclass AND x.pos=p.ctid JOIN %s c ON %s
        WHERE (%s) IS NULL OR (%s)::timestamptz+x.horizon<=transaction_timestamp()
        ON CONFLICT DO NOTHING',e.child::text,e.parent,e.parent::text,e.child,e.matches,e.latest,e.latest);
      GET DIAGNOSTICS changed = ROW_COUNT;
      moves := moves + changed;
    END LOOP;
    EXIT WHEN moves=0;
  END LOOP;

  -- Keep a business record if a newer receipt, unfinished report, binding or other retained row needs it.
  -- When its owner is kept, restore every selected detail to the retained set too.
  LOOP
    moves := 0;
    FOR e IN SELECT * FROM retention_edges WHERE parent IN (SELECT DISTINCT rel FROM retention_rows) OR owned LOOP
      EXECUTE format('DELETE FROM retention_rows x USING %s p
        WHERE x.rel=%L::regclass AND x.pos=p.ctid AND EXISTS (
          SELECT FROM %s c WHERE %s AND NOT EXISTS (
            SELECT FROM retention_rows k WHERE k.rel=%L::regclass AND k.pos=c.ctid))',
        e.parent,e.parent::text,e.child,e.matches,e.child::text);
      GET DIAGNOSTICS changed = ROW_COUNT;
      moves := moves + changed;
      IF e.owned THEN
        EXECUTE format('DELETE FROM retention_rows x USING %s c
          WHERE x.rel=%L::regclass AND x.pos=c.ctid AND EXISTS (
            SELECT FROM %s p WHERE %s AND NOT EXISTS (
              SELECT FROM retention_rows k WHERE k.rel=%L::regclass AND k.pos=p.ctid))',
          e.child,e.child::text,e.parent,e.matches,e.parent::text);
        GET DIAGNOSTICS changed = ROW_COUNT;
        moves := moves + changed;
      END IF;
    END LOOP;
    EXIT WHEN moves=0;
  END LOOP;
END
$plan$;

DROP VIEW pg_temp.closed_library_items,pg_temp.withdrawn_publications;

-- The only output is per-table totals. Preview rolls the entire transaction back.
SELECT rel::regclass::text AS record_table,count(*) AS eligible FROM retention_rows GROUP BY rel ORDER BY 1;
\if :apply_retention
  SELECT set_config('student_care.retention_mode','expire',true) AS retention_mode \gset
  -- Preserve current points, including the last correction to each expiring event.
  INSERT INTO public.campus_point_opening_totals AS opening(tenant_id,campus_id,student_id,score,balance)
    SELECT e.tenant_id,e.campus_id,e.student_id,
           coalesce(sum(v.delta) FILTER (WHERE v.kind <> 'REDEEM'),0),coalesce(sum(v.delta),0)
      FROM public.campus_point_events e
      JOIN retention_rows x ON x.rel=e.tableoid AND x.pos=e.ctid
      LEFT JOIN public.campus_effective_point_events v
        ON (v.tenant_id,v.campus_id,v.id)=(e.tenant_id,e.campus_id,e.id)
      GROUP BY e.tenant_id,e.campus_id,e.student_id
    ON CONFLICT (tenant_id,campus_id,student_id) DO UPDATE
      SET score=opening.score+excluded.score,balance=opening.balance+excluded.balance;

  -- Delete owners only after their selected details. No cascade can silently discard
  -- a retained row: every foreign key, including those of new tables, was checked above.
  CREATE TEMP TABLE retention_remaining ON COMMIT DROP AS SELECT DISTINCT rel FROM retention_rows;
  DO $expire$
  DECLARE t oid; expected bigint; removed bigint;
  BEGIN
    LOOP
      EXIT WHEN NOT EXISTS (SELECT FROM retention_remaining);
      SELECT r.rel INTO t FROM retention_remaining r WHERE NOT EXISTS (
        SELECT FROM retention_edges e JOIN retention_remaining c ON c.rel=e.child
        WHERE e.parent=r.rel AND e.child<>e.parent
      ) ORDER BY r.rel LIMIT 1;
      IF NOT FOUND THEN RAISE EXCEPTION 'Circular retention dependency, nothing committed'; END IF;
      SELECT count(*) INTO expected FROM retention_rows WHERE rel=t;
      EXECUTE format('DELETE FROM %s r USING retention_rows x WHERE x.rel=$1 AND x.pos=r.ctid',t::regclass) USING t;
      GET DIAGNOSTICS removed = ROW_COUNT;
      IF removed <> expected THEN RAISE EXCEPTION 'Retention count changed, nothing committed'; END IF;
      DELETE FROM retention_remaining WHERE rel=t;
    END LOOP;
  END
  $expire$;
  COMMIT;
\else
  ROLLBACK;
\endif
