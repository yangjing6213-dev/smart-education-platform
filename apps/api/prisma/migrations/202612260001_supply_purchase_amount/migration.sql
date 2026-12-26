ALTER TABLE supply_requests ADD COLUMN purchase_amount_cents integer
  CONSTRAINT supply_purchase_amount_nonnegative CHECK (purchase_amount_cents >= 0);
