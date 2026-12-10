BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';

ALTER TABLE public.campuses ADD COLUMN teacher_attendance_default_from date NOT NULL
  DEFAULT ((CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Shanghai')::date + 1);

ALTER TABLE public.teacher_attendance_exceptions ADD COLUMN schedule_override text,
  ADD CONSTRAINT teacher_attendance_personal_override_check
  CHECK (schedule_override IS NULL OR (
    teacher_id IS NOT NULL AND schedule_override IN ('WORK','REST','DEFAULT')
  ));

COMMIT;
