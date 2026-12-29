-- Até cinco comprovantes por baixa externa: o primeiro segue em proof_url, os demais aqui.
-- Padrão constante, sem reescrita da tabela.
ALTER TABLE public.invoice_external_payments
  ADD COLUMN IF NOT EXISTS additional_proof_urls text[] NOT NULL DEFAULT '{}';
