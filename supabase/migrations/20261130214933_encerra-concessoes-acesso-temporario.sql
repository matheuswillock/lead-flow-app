-- Encerra as concessões de acesso temporário (billing_access_graces) ainda ativas.
-- Decisão do dono (2026-11-30, ajustada em 2026-12-06): a partir de agora o acesso segue os pagamentos válidos. Quem estava
-- vencido ou perdeu o Member PRO entra na carência da virada (até o fim do dia 09/12 em Brasília) e depois fica em
-- somente leitura. Nenhum time fica em acesso pausado.
-- Não apaga linhas: marca como resolvidas, para a trilha continuar e dar para reativar uma a uma.
-- Rollback (por concessão): UPDATE ... SET "isActive" = true, "resolvedAt" = NULL, "resolvedReason" = NULL WHERE id = ...
UPDATE "public"."billing_access_graces"
SET "isActive" = false,
    "resolvedAt" = now(),
    "resolvedReason" = 'Encerrada na virada de 2026-12-06: acesso passa a seguir os pagamentos válidos (carência até o fim de 09/12 e depois somente leitura).',
    "updatedAt" = now()
WHERE "isActive" = true;
