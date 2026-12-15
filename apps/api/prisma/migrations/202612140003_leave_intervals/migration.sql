-- Preserve legacy whole-day requests and every previous revision as a null pair.
BEGIN;

ALTER TABLE "leave_requests"
  ADD COLUMN "start_time" VARCHAR(5),
  ADD COLUMN "end_time" VARCHAR(5),
  ADD CONSTRAINT "leave_requests_time_range_check" CHECK (
    ("start_time" IS NULL AND "end_time" IS NULL)
    OR ("start_time" IS NOT NULL AND "end_time" IS NOT NULL
      AND "start_date" = "end_date"
      AND "start_time" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
      AND "end_time" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
      AND "start_time" < "end_time")
  );

ALTER TABLE "leave_request_revisions"
  ADD COLUMN "start_time" VARCHAR(5),
  ADD COLUMN "end_time" VARCHAR(5),
  ADD CONSTRAINT "leave_request_revisions_time_range_check" CHECK (
    ("start_time" IS NULL AND "end_time" IS NULL)
    OR ("start_time" IS NOT NULL AND "end_time" IS NOT NULL
      AND "start_date" = "end_date"
      AND "start_time" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
      AND "end_time" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
      AND "start_time" < "end_time")
  );

-- A genuine departure is recorded even if it crosses approved leave. Keep the conflict for review.
ALTER TABLE "attendance_records" ADD COLUMN "leave_overlap" BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE "attendance_record_revisions" ADD COLUMN "leave_overlap" BOOLEAN NOT NULL DEFAULT FALSE;

COMMIT;
