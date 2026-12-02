-- Tela Comissões: comissão a receber por venda (CRM ou manual) e suas parcelas mensais.
-- Idempotente. Acesso só pelo servidor (service_role), como as tabelas financeiras recentes.

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_type t
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE n.nspname = 'public'
      AND t.typname = 'CommissionInstallmentStatus'
  ) THEN
    CREATE TYPE "public"."CommissionInstallmentStatus" AS ENUM ('pending', 'received');
  END IF;
END
$$;

CREATE TABLE IF NOT EXISTS "public"."corretor_studio_commission_entry" (
  "id" UUID NOT NULL,
  "teamId" UUID NOT NULL,
  "leadFinalizedId" UUID,
  "clientName" TEXT NOT NULL,
  "operadora" TEXT NOT NULL,
  "sdrId" UUID,
  "closerId" UUID,
  "origin" TEXT,
  "production" TEXT,
  "saleAmount" DECIMAL(12, 2) NOT NULL,
  "commissionPercent" DECIMAL(7, 2) NOT NULL,
  "startDate" TIMESTAMPTZ(6) NOT NULL,
  "isAdvanced" BOOLEAN NOT NULL DEFAULT false,
  "advanceFeePercent" DECIMAL(5, 2),
  "notes" TEXT,
  "createdBy" UUID,
  "updatedBy" UUID,
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "corretor_studio_commission_entry_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "corretor_studio_commission_entry_percent_check" CHECK ("commissionPercent" > 0),
  CONSTRAINT "corretor_studio_commission_entry_sale_amount_check" CHECK ("saleAmount" > 0),
  CONSTRAINT "corretor_studio_commission_entry_advance_fee_check" CHECK (
    "advanceFeePercent" IS NULL OR ("advanceFeePercent" >= 0 AND "advanceFeePercent" < 100)
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS "corretor_studio_commission_entry_leadFinalizedId_key"
  ON "public"."corretor_studio_commission_entry"("leadFinalizedId");
CREATE INDEX IF NOT EXISTS "corretor_studio_commission_entry_teamId_startDate_idx"
  ON "public"."corretor_studio_commission_entry"("teamId", "startDate");

CREATE TABLE IF NOT EXISTS "public"."corretor_studio_commission_installment" (
  "id" UUID NOT NULL,
  "entryId" UUID NOT NULL,
  "number" INTEGER NOT NULL,
  "percent" DECIMAL(7, 2) NOT NULL,
  "amount" DECIMAL(12, 2) NOT NULL,
  "dueMonth" TIMESTAMPTZ(6) NOT NULL,
  "status" "public"."CommissionInstallmentStatus" NOT NULL DEFAULT 'pending',
  "receivedAt" TIMESTAMPTZ(6),
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "corretor_studio_commission_installment_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "corretor_studio_commission_installment_entryId_number_key"
  ON "public"."corretor_studio_commission_installment"("entryId", "number");

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'corretor_studio_commission_entry_teamId_fkey') THEN
    ALTER TABLE "public"."corretor_studio_commission_entry"
      ADD CONSTRAINT "corretor_studio_commission_entry_teamId_fkey"
      FOREIGN KEY ("teamId") REFERENCES "public"."corretor_studio_teams"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'corretor_studio_commission_entry_leadFinalizedId_fkey') THEN
    ALTER TABLE "public"."corretor_studio_commission_entry"
      ADD CONSTRAINT "corretor_studio_commission_entry_leadFinalizedId_fkey"
      FOREIGN KEY ("leadFinalizedId") REFERENCES "public"."corretor_studio_lead_finalized"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'corretor_studio_commission_entry_sdrId_fkey') THEN
    ALTER TABLE "public"."corretor_studio_commission_entry"
      ADD CONSTRAINT "corretor_studio_commission_entry_sdrId_fkey"
      FOREIGN KEY ("sdrId") REFERENCES "public"."corretor_studio_profiles"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'corretor_studio_commission_entry_closerId_fkey') THEN
    ALTER TABLE "public"."corretor_studio_commission_entry"
      ADD CONSTRAINT "corretor_studio_commission_entry_closerId_fkey"
      FOREIGN KEY ("closerId") REFERENCES "public"."corretor_studio_profiles"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'corretor_studio_commission_installment_entryId_fkey') THEN
    ALTER TABLE "public"."corretor_studio_commission_installment"
      ADD CONSTRAINT "corretor_studio_commission_installment_entryId_fkey"
      FOREIGN KEY ("entryId") REFERENCES "public"."corretor_studio_commission_entry"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END
$$;

ALTER TABLE "public"."corretor_studio_commission_entry" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."corretor_studio_commission_installment" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE "public"."corretor_studio_commission_entry" FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE "public"."corretor_studio_commission_installment" FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE "public"."corretor_studio_commission_entry" TO service_role;
GRANT ALL ON TABLE "public"."corretor_studio_commission_installment" TO service_role;
