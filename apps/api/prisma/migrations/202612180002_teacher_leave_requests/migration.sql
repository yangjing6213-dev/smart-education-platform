-- Local business time, in minutes, in the same Beijing calendar as teacher attendance.
BEGIN;
SET LOCAL lock_timeout = '5s';
CREATE TABLE teacher_leave_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  campus_id uuid NOT NULL,
  teacher_id uuid NOT NULL REFERENCES users(id),
  start_at timestamp NOT NULL,
  end_at timestamp NOT NULL,
  reason varchar(300) NOT NULL CHECK (btrim(reason) <> ''),
  status varchar(8) NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING','APPROVED','RETURNED')),
  created_at timestamptz NOT NULL DEFAULT now(),
  reviewer_id uuid REFERENCES users(id),
  review_reason varchar(300),
  reviewed_at timestamptz,
  FOREIGN KEY (tenant_id,campus_id) REFERENCES campuses(tenant_id,id),
  CHECK (start_at < end_at),
  CHECK (reviewer_id IS NULL OR reviewer_id <> teacher_id),
  CHECK ((status='PENDING' AND reviewer_id IS NULL AND reviewed_at IS NULL AND review_reason IS NULL)
      OR (status<>'PENDING' AND reviewer_id IS NOT NULL AND reviewed_at IS NOT NULL AND review_reason IS NOT NULL AND btrim(review_reason) <> ''))
);
CREATE INDEX teacher_leave_calendar ON teacher_leave_requests(tenant_id,campus_id,teacher_id,start_at,end_at)
  WHERE status IN ('PENDING','APPROVED');
CREATE INDEX teacher_leave_reviews ON teacher_leave_requests(tenant_id,campus_id,status,created_at DESC);
COMMIT;
