-- Na renovação de planos não anuais (apenas o anual tem usuários ilimitados), o master
-- pode adicionar novos usuários adicionais junto com a renovação. Eles são criados e
-- recebem convite quando o pagamento é confirmado.
--
-- Seguro para os dados existentes: coluna nova com padrão vazio '[]'.
-- Rollback:
--   ALTER TABLE "public"."billing_grace_payments" DROP COLUMN IF EXISTS "added_users";

ALTER TABLE "public"."billing_grace_payments"
  ADD COLUMN IF NOT EXISTS "added_users" jsonb NOT NULL DEFAULT '[]'::jsonb;
