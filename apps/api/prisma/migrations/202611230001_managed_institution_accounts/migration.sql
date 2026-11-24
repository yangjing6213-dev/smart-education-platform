ALTER TABLE "memberships"
ADD COLUMN "role" VARCHAR(24);

ALTER TABLE "memberships"
ADD CONSTRAINT "memberships_role_check"
CHECK ("role" IS NULL OR "role" IN ('GUARDIAN', 'STAFF', 'INSTITUTION_ADMIN'));

CREATE TABLE "managed_account_audit_events" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenant_id" UUID NOT NULL,
  "actor_user_id" UUID NOT NULL,
  "subject_user_id" UUID NOT NULL,
  "role" VARCHAR(24) NOT NULL,
  "action" VARCHAR(16) NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "managed_account_audit_events_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "managed_account_audit_events_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "managed_account_audit_events_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "managed_account_audit_events_subject_user_id_fkey" FOREIGN KEY ("subject_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "managed_account_audit_events_role_check" CHECK ("role" IN ('GUARDIAN', 'STAFF', 'INSTITUTION_ADMIN')),
  CONSTRAINT "managed_account_audit_events_action_check" CHECK ("action" IN ('CREATED', 'SUSPENDED', 'RESTORED'))
);

CREATE INDEX "managed_account_audit_events_tenant_time_idx"
ON "managed_account_audit_events"("tenant_id", "created_at" DESC);

CREATE INDEX "managed_account_audit_events_subject_time_idx"
ON "managed_account_audit_events"("subject_user_id", "created_at" DESC);
