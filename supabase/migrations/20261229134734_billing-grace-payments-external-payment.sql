-- Baixa externa da renovação: referência, comprovante, operador e data, como já existe em
-- backoffice_payments. Coluna anulável, sem reescrita da tabela.
ALTER TABLE public.billing_grace_payments
  ADD COLUMN IF NOT EXISTS external_payment jsonb;
