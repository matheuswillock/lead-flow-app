-- Upgrade de prazo da assinatura pelo master: nova ação pendente paga pelo checkout de add-on.
-- Apenas altera o enum; fica em arquivo próprio porque um valor novo de enum não pode ser
-- usado na mesma transação em que é criado.
-- Rollback: valores de enum não são removíveis sem recriar o tipo; o valor novo é inofensivo se ficar sem uso.
ALTER TYPE public.pending_action_type ADD VALUE IF NOT EXISTS 'upgrade_subscription_cycle';
