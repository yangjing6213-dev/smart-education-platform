BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';

CREATE TABLE public.meal_plan_photos (
  tenant_id uuid NOT NULL,
  campus_id uuid NOT NULL,
  meal_plan_id uuid NOT NULL,
  asset_id uuid NOT NULL,
  PRIMARY KEY (tenant_id,campus_id,meal_plan_id),
  FOREIGN KEY (tenant_id,campus_id,meal_plan_id) REFERENCES public.meal_plans(tenant_id,campus_id,id) ON DELETE RESTRICT,
  FOREIGN KEY (tenant_id,campus_id,asset_id) REFERENCES public.campus_media_assets(tenant_id,campus_id,id) ON DELETE RESTRICT
);
CREATE INDEX meal_plan_photos_asset_idx ON public.meal_plan_photos (tenant_id,campus_id,asset_id);
COMMIT;
