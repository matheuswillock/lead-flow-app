-- Repasse da recorrência antiga de cada conta ao provedor ativo no vencimento (decisões 27 e 28).
-- Uma linha por assinatura: quando a emissão parou, o ciclo repassado, o aviso ao master e o lease
-- do cron. Gerada por `db:migrate:from-prisma`; o diff trouxe também ruído de drift de outras
-- tabelas (DROP de constraints e índices que existem no remoto), removido nesta revisão.
--
-- Seguro para os dados existentes: tabela nova, sem alteração em tabelas atuais.
-- Rollback: DROP TABLE "public"."legacy_recurrence_cutovers";

CREATE TABLE IF NOT EXISTS "public"."legacy_recurrence_cutovers" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "profile_id" UUID NOT NULL,
  "provider" TEXT NOT NULL,
  "recurrence_id" TEXT NOT NULL,
  "external_account_context" TEXT NOT NULL,
  "stopped_at" TIMESTAMPTZ(6),
  "routed_cycle_key" TEXT,
  "routed_provider" TEXT,
  "routed_at" TIMESTAMPTZ(6),
  "notified_at" TIMESTAMPTZ(6),
  "next_check_on" TEXT,
  "attempt_count" INTEGER NOT NULL DEFAULT 0,
  "last_error" TEXT,
  "lease_owner" TEXT,
  "lease_expires_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "legacy_recurrence_cutovers_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "legacy_recurrence_cutovers_profile_id_fkey"
    FOREIGN KEY ("profile_id") REFERENCES "public"."corretor_studio_profiles"("id")
    ON DELETE CASCADE ON UPDATE NO ACTION
);

CREATE UNIQUE INDEX IF NOT EXISTS "legacy_recurrence_cutovers_profile_id_key"
  ON "public"."legacy_recurrence_cutovers" ("profile_id");

CREATE UNIQUE INDEX IF NOT EXISTS "legacy_recurrence_cutovers_recurrence_key"
  ON "public"."legacy_recurrence_cutovers" ("provider", "external_account_context", "recurrence_id");

CREATE INDEX IF NOT EXISTS "legacy_recurrence_cutovers_due_idx"
  ON "public"."legacy_recurrence_cutovers" ("routed_at", "next_check_on");
