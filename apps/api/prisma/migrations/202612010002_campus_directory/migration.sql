
SET lock_timeout = '5s';
SET statement_timeout = '30s';
CREATE TABLE "campus_classes" (
 "tenant_id" uuid NOT NULL, "campus_id" uuid NOT NULL, "class_ref" varchar(80) NOT NULL,
 "status" varchar(8) NOT NULL DEFAULT 'ACTIVE' CHECK ("status" IN ('ACTIVE','ARCHIVED')),
 "version" integer NOT NULL DEFAULT 1 CHECK ("version">0),
 "updated_at" timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY ("tenant_id","campus_id","class_ref"),
 FOREIGN KEY ("tenant_id","campus_id") REFERENCES "campuses"("tenant_id","id") ON DELETE RESTRICT ON UPDATE CASCADE,
 CHECK (length(trim("class_ref"))>0)
);
CREATE TABLE "campus_student_profiles" (
 "tenant_id" uuid NOT NULL, "campus_id" uuid NOT NULL, "student_id" uuid NOT NULL,
 "private_payload" text NOT NULL CHECK (length("private_payload") BETWEEN 20 AND 32768),
 "version" integer NOT NULL CHECK ("version">0), "updated_at" timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY ("tenant_id","campus_id","student_id"),
 FOREIGN KEY ("tenant_id","campus_id","student_id") REFERENCES "students"("tenant_id","campus_id","id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE TABLE "campus_staff_profiles" (
 "tenant_id" uuid NOT NULL, "campus_id" uuid NOT NULL, "actor_id" uuid NOT NULL,
 "private_payload" text NOT NULL CHECK (length("private_payload") BETWEEN 20 AND 32768),
 "version" integer NOT NULL CHECK ("version">0), "updated_at" timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY ("tenant_id","campus_id","actor_id"),
 FOREIGN KEY ("tenant_id","campus_id") REFERENCES "campuses"("tenant_id","id") ON DELETE RESTRICT ON UPDATE CASCADE,
 FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE TABLE "campus_guardian_contacts" (
 "tenant_id" uuid NOT NULL, "campus_id" uuid NOT NULL, "actor_id" uuid NOT NULL,
 "private_payload" text NOT NULL CHECK (length("private_payload") BETWEEN 20 AND 32768),
 "version" integer NOT NULL CHECK ("version">0), "updated_at" timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY ("tenant_id","campus_id","actor_id"),
 FOREIGN KEY ("tenant_id","campus_id") REFERENCES "campuses"("tenant_id","id") ON DELETE RESTRICT ON UPDATE CASCADE,
 FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE TABLE "campus_directory_events" (
 "tenant_id" uuid NOT NULL, "campus_id" uuid NOT NULL, "id" uuid NOT NULL,
 "actor_id" uuid NOT NULL, "subject_id" varchar(80) NOT NULL,
 "action" varchar(32) NOT NULL CHECK ("action" IN ('CLASS_CREATED','STUDENT_SAVED','STUDENT_ARCHIVED','STUDENT_RESTORED','STAFF_SAVED','GUARDIAN_LINKED','GUARDIAN_CONTACT_SAVED')),
 "details" jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof("details")='object'),
 "record_version" integer NOT NULL CHECK ("record_version">0), "occurred_at" timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY ("tenant_id","campus_id","id"),
 FOREIGN KEY ("tenant_id","campus_id") REFERENCES "campuses"("tenant_id","id") ON DELETE RESTRICT ON UPDATE CASCADE,
 FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "campus_directory_events_scope_time_idx" ON "campus_directory_events"("tenant_id","campus_id","occurred_at" DESC);
