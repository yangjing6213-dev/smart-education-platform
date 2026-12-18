ALTER TYPE "pickup_recipient" ADD VALUE 'delegate';

-- Compare the enum as text so this check is valid even when the migration runs in one transaction.
ALTER TABLE "pickup_authorizations"
  ADD COLUMN "delegate_name" VARCHAR(20),
  ADD COLUMN "delegate_relation" VARCHAR(10),
  ADD CONSTRAINT "pickup_authorizations_delegate_details_check" CHECK (
    (
      "authorized_party_ref"::text = 'delegate'
      AND "type" = 'TEMPORARY'
      AND "start_date" = "end_date" AND "start_time" < "end_time"
      AND "delegate_name" IS NOT NULL AND char_length(btrim("delegate_name")) BETWEEN 2 AND 20
      AND "delegate_relation" IS NOT NULL AND char_length(btrim("delegate_relation")) BETWEEN 2 AND 10
    ) OR (
      "authorized_party_ref"::text <> 'delegate'
      AND "delegate_name" IS NULL AND "delegate_relation" IS NULL
    )
  );
