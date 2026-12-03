DO $$
BEGIN
  CREATE TYPE "public"."backoffice_proposal_status" AS ENUM ('active', 'accepted', 'expired', 'revoked');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "public"."backoffice_proposals" (
  "id" uuid NOT NULL DEFAULT gen_random_uuid(),
  "publicCode" character varying(64) NOT NULL,
  "leadId" uuid NOT NULL,
  "productId" uuid NOT NULL,
  "title" text NOT NULL,
  "recipients" text[] NOT NULL DEFAULT ARRAY[]::text[],
  "deliverablesJson" jsonb NOT NULL,
  "inclusions" text[] NOT NULL DEFAULT ARRAY['Acesso ao Corretor Studio']::text[],
  "termMonths" integer NOT NULL DEFAULT 3,
  "totalCents" integer NOT NULL,
  "maxInstallments" integer NOT NULL DEFAULT 6,
  "whatsappPhone" text NOT NULL,
  "whatsappMessage" text NOT NULL,
  "status" "public"."backoffice_proposal_status" NOT NULL DEFAULT 'active',
  "expiresAt" timestamp(6) with time zone NOT NULL,
  "sentAt" timestamp(6) with time zone,
  "viewedAt" timestamp(6) with time zone,
  "revokedAt" timestamp(6) with time zone,
  "createdByProfileId" uuid,
  "createdAt" timestamp(6) with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" timestamp(6) with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "backoffice_proposals_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "backoffice_proposals_publicCode_key" ON "public"."backoffice_proposals" ("publicCode");
CREATE INDEX IF NOT EXISTS "backoffice_proposals_lead_id_idx" ON "public"."backoffice_proposals" ("leadId");
CREATE INDEX IF NOT EXISTS "backoffice_proposals_product_id_idx" ON "public"."backoffice_proposals" ("productId");
CREATE INDEX IF NOT EXISTS "backoffice_proposals_expires_at_idx" ON "public"."backoffice_proposals" ("expiresAt");
CREATE INDEX IF NOT EXISTS "backoffice_proposals_status_idx" ON "public"."backoffice_proposals" ("status");

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'backoffice_proposals_leadId_fkey') THEN
    ALTER TABLE "public"."backoffice_proposals"
      ADD CONSTRAINT "backoffice_proposals_leadId_fkey"
      FOREIGN KEY ("leadId") REFERENCES "public"."backoffice_leads"("id")
      ON UPDATE CASCADE ON DELETE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'backoffice_proposals_productId_fkey') THEN
    ALTER TABLE "public"."backoffice_proposals"
      ADD CONSTRAINT "backoffice_proposals_productId_fkey"
      FOREIGN KEY ("productId") REFERENCES "public"."backoffice_products"("id")
      ON UPDATE CASCADE ON DELETE RESTRICT;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'backoffice_proposals_createdByProfileId_fkey') THEN
    ALTER TABLE "public"."backoffice_proposals"
      ADD CONSTRAINT "backoffice_proposals_createdByProfileId_fkey"
      FOREIGN KEY ("createdByProfileId") REFERENCES "public"."corretor_studio_profiles"("id")
      ON UPDATE CASCADE ON DELETE SET NULL;
  END IF;
END $$;
