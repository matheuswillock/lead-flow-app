-- Add EXEMPT grant type and team_feature_addons table for WhatsApp Studio / feature add-ons

ALTER TYPE "public"."backoffice_feature_grant_type" ADD VALUE IF NOT EXISTS 'EXEMPT';

DO $$
BEGIN
  CREATE TYPE "public"."team_feature_addon_status" AS ENUM ('active', 'canceled', 'expired');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END
$$;

CREATE TABLE IF NOT EXISTS "public"."team_feature_addons" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "team_id" UUID NOT NULL,
  "master_profile_id" UUID NOT NULL,
  "feature_slug" TEXT NOT NULL,
  "product_slug" TEXT NOT NULL,
  "billing_cycle" TEXT NOT NULL,
  "monthly_price" DECIMAL(12, 2) NOT NULL,
  "status" "public"."team_feature_addon_status" NOT NULL DEFAULT 'active',
  "current_period_start" TIMESTAMPTZ(6) NOT NULL,
  "current_period_end" TIMESTAMPTZ(6) NOT NULL,
  "platform_purchase_id" UUID,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "team_feature_addons_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "team_feature_addons_platform_purchase_id_key"
  ON "public"."team_feature_addons"("platform_purchase_id");

CREATE UNIQUE INDEX IF NOT EXISTS "team_feature_addons_team_feature_key"
  ON "public"."team_feature_addons"("team_id", "feature_slug");

CREATE INDEX IF NOT EXISTS "team_feature_addons_master_status_idx"
  ON "public"."team_feature_addons"("master_profile_id", "status");

CREATE INDEX IF NOT EXISTS "team_feature_addons_feature_status_idx"
  ON "public"."team_feature_addons"("feature_slug", "status");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'team_feature_addons_team_id_fkey'
  ) THEN
    ALTER TABLE "public"."team_feature_addons"
      ADD CONSTRAINT "team_feature_addons_team_id_fkey"
      FOREIGN KEY ("team_id") REFERENCES "public"."corretor_studio_teams"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END
$$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'team_feature_addons_master_profile_id_fkey'
  ) THEN
    ALTER TABLE "public"."team_feature_addons"
      ADD CONSTRAINT "team_feature_addons_master_profile_id_fkey"
      FOREIGN KEY ("master_profile_id") REFERENCES "public"."corretor_studio_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END
$$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'team_feature_addons_platform_purchase_id_fkey'
  ) THEN
    ALTER TABLE "public"."team_feature_addons"
      ADD CONSTRAINT "team_feature_addons_platform_purchase_id_fkey"
      FOREIGN KEY ("platform_purchase_id") REFERENCES "public"."corretor_studio_platform_purchases"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END
$$;
