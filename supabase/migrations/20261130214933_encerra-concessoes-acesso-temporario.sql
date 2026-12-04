-- Encerra as concessões de acesso temporário (billing_access_graces) ainda ativas.
-- Decisão do dono (2026-11-30): a partir de agora o acesso segue os pagamentos válidos. Quem estava
-- vencido ou perdeu o Member PRO entra na carência padrão de 5 dias contada de 30/11 (até o fim do
-- dia 05/12 em Brasília) e depois fica em somente leitura. Nenhum time fica em acesso pausado.
-- Não apaga linhas: marca como resolvidas, para a trilha continuar e dar para reativar uma a uma.
-- Rollback (por concessão): UPDATE ... SET "isActive" = true, "resolvedAt" = NULL, "resolvedReason" = NULL WHERE id = ...
UPDATE "public"."billing_access_graces"
SET "isActive" = false,
    "resolvedAt" = now(),
    "resolvedReason" = 'Encerrada em 2026-11-30: acesso passa a seguir os pagamentos válidos (carência padrão de 5 dias a partir de 30/11 e depois somente leitura).',
    "updatedAt" = now()
WHERE "isActive" = true;
