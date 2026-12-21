-- Keep only the current optional explanation, separate from revisions and notifications.
ALTER TABLE "leave_requests"
  ADD COLUMN "reason_note" VARCHAR(200),
  ADD CONSTRAINT "leave_requests_reason_note_check" CHECK (
    "reason_note" IS NULL OR length(btrim("reason_note")) BETWEEN 1 AND 200
  );
