BEGIN;
-- Preserve the original single-class reference for previously submitted reports.
ALTER TABLE public.staff_daily_reports
  ADD COLUMN covered_class_refs varchar(80)[] NOT NULL DEFAULT '{}',
  ADD CONSTRAINT daily_covered_includes_original CHECK (
    cardinality(covered_class_refs) = 0 OR
    (array_position(covered_class_refs, NULL) IS NULL AND class_ref = ANY(covered_class_refs))
  );
COMMIT;
