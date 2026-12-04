-- Run as the owner in the same transaction that creates these five new tables.
REVOKE ALL PRIVILEGES ON TABLE
  public.teacher_attendance_rules,
  public.teacher_attendance_enrollments,
  public.teacher_attendance_exceptions,
  public.teacher_attendance_facts,
  public.teacher_attendance_corrections
FROM PUBLIC, enhe_trial_app_a1485;

GRANT SELECT (id, tenant_id, campus_id, payload, effective_date, created_at),
      INSERT (tenant_id, campus_id, effective_date, payload, actor_id)
ON public.teacher_attendance_rules TO enhe_trial_app_a1485;

GRANT SELECT (tenant_id, teacher_id, start_date, campus_id, actor_id),
      INSERT (tenant_id, campus_id, teacher_id, start_date, actor_id),
      UPDATE (start_date, campus_id, actor_id)
ON public.teacher_attendance_enrollments TO enhe_trial_app_a1485;

GRANT SELECT (id, tenant_id, campus_id, teacher_id, day, slots, reason, created_at),
      INSERT (tenant_id, campus_id, teacher_id, day, slots, reason, actor_id)
ON public.teacher_attendance_exceptions TO enhe_trial_app_a1485;

GRANT SELECT (tenant_id, campus_id, teacher_id, day, slot, rule_id, definition, original_at, source),
      INSERT (tenant_id, campus_id, teacher_id, day, slot, rule_id, definition),
      UPDATE (original_at, source, accuracy_m, distance_m)
ON public.teacher_attendance_facts TO enhe_trial_app_a1485;

GRANT SELECT (id, tenant_id, campus_id, teacher_id, day, slot, actual_time, reason, status, review_reason, created_at),
      INSERT (tenant_id, campus_id, teacher_id, day, slot, actual_time, reason),
      UPDATE (status, review_reason, reviewer_id, reviewed_at)
ON public.teacher_attendance_corrections TO enhe_trial_app_a1485;
