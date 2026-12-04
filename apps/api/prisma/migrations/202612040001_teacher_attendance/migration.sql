-- Independent employee attendance. Teacher device coordinates are never stored.
BEGIN;
SET LOCAL lock_timeout = '5s';
CREATE TABLE teacher_attendance_rules (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL, campus_id uuid NOT NULL,
 effective_date date NOT NULL, payload jsonb NOT NULL, actor_id uuid NOT NULL REFERENCES users(id),
 created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY (tenant_id,campus_id) REFERENCES campuses(tenant_id,id),
 UNIQUE(tenant_id,campus_id,id)
);
CREATE INDEX teacher_attendance_rules_effective ON teacher_attendance_rules(tenant_id,campus_id,effective_date DESC,created_at DESC);
CREATE TABLE teacher_attendance_enrollments (
 tenant_id uuid NOT NULL, campus_id uuid NOT NULL, teacher_id uuid NOT NULL REFERENCES users(id),
 start_date date NOT NULL, actor_id uuid NOT NULL REFERENCES users(id), created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(tenant_id,teacher_id), FOREIGN KEY(tenant_id,campus_id) REFERENCES campuses(tenant_id,id)
);
CREATE TABLE teacher_attendance_exceptions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL, campus_id uuid NOT NULL,
 teacher_id uuid REFERENCES users(id), day date NOT NULL, slots jsonb NOT NULL, reason varchar(300) NOT NULL,
 actor_id uuid NOT NULL REFERENCES users(id), created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(tenant_id,campus_id) REFERENCES campuses(tenant_id,id)
);
CREATE INDEX teacher_attendance_exception_lookup ON teacher_attendance_exceptions(tenant_id,campus_id,day,teacher_id,created_at DESC);
CREATE TABLE teacher_attendance_facts (
 tenant_id uuid NOT NULL, campus_id uuid NOT NULL, teacher_id uuid NOT NULL REFERENCES users(id), day date NOT NULL,
 slot varchar(8) NOT NULL CHECK(slot IN('AM_IN','AM_OUT','PM_IN','PM_OUT')),
 rule_id uuid NOT NULL, definition jsonb NOT NULL, original_at timestamptz,
 source varchar(4) CHECK(source IN('WEB','MINI')), distance_m double precision CHECK(distance_m BETWEEN 0 AND 200.000000001),
 accuracy_m double precision CHECK(accuracy_m>0 AND accuracy_m<=50),
 CHECK ((original_at IS NULL AND source IS NULL AND distance_m IS NULL AND accuracy_m IS NULL)
 OR (original_at IS NOT NULL AND source IS NOT NULL AND distance_m IS NOT NULL AND accuracy_m IS NOT NULL)),
 PRIMARY KEY(tenant_id,teacher_id,day,slot), UNIQUE(tenant_id,campus_id,teacher_id,day,slot),
 FOREIGN KEY(tenant_id,campus_id,rule_id) REFERENCES teacher_attendance_rules(tenant_id,campus_id,id)
);
CREATE INDEX teacher_attendance_facts_scope ON teacher_attendance_facts(tenant_id,campus_id,day);
CREATE TABLE teacher_attendance_corrections (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL, campus_id uuid NOT NULL, teacher_id uuid NOT NULL,
 day date NOT NULL, slot varchar(8) NOT NULL, actual_time char(5) NOT NULL CHECK(actual_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
 reason varchar(300) NOT NULL, status varchar(8) NOT NULL DEFAULT 'PENDING' CHECK(status IN('PENDING','APPROVED','RETURNED')),
 created_at timestamptz NOT NULL DEFAULT now(), reviewer_id uuid REFERENCES users(id), review_reason varchar(300), reviewed_at timestamptz,
 FOREIGN KEY(tenant_id,campus_id,teacher_id,day,slot) REFERENCES teacher_attendance_facts(tenant_id,campus_id,teacher_id,day,slot),
 CHECK (reviewer_id IS NULL OR reviewer_id<>teacher_id),
 CHECK ((status='PENDING' AND reviewer_id IS NULL AND reviewed_at IS NULL AND review_reason IS NULL)
    OR (status<>'PENDING' AND reviewer_id IS NOT NULL AND reviewed_at IS NOT NULL AND review_reason IS NOT NULL))
);
CREATE UNIQUE INDEX teacher_attendance_pending ON teacher_attendance_corrections(tenant_id,teacher_id,day,slot) WHERE status='PENDING';
CREATE INDEX teacher_attendance_review_scope ON teacher_attendance_corrections(tenant_id,campus_id,day);
COMMIT;
