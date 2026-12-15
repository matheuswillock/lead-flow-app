-- Na renovação o master pode reavaliar seus times: desativar times existentes para reduzir
-- custo ou adicionar novos times. As alterações só são aplicadas quando o pagamento é confirmado.
--
-- Seguro para os dados existentes: colunas novas com padrão vazio, então nenhuma renovação
-- antiga desativa ou cria times.
-- Rollback:
--   ALTER TABLE "public"."billing_grace_payments" DROP COLUMN IF EXISTS "revoked_team_ids";
--   ALTER TABLE "public"."billing_grace_payments" DROP COLUMN IF EXISTS "added_team_names";

ALTER TABLE "public"."billing_grace_payments"
  ADD COLUMN IF NOT EXISTS "revoked_team_ids" uuid[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS "added_team_names" text[] NOT NULL DEFAULT '{}';
