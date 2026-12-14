-- Parcelas do ledger da adesão que um pagamento do provider quita (adesão já ativada).
-- Vazio = pagamento da adesão inteira. Só este ALTER pertence à mudança: o restante do diff gerado
-- era drift do banco local compartilhado e foi removido na revisão.
alter table "public"."backoffice_adhesion_payments"
  add column if not exists "ledger_installment_indexes" integer[] default ARRAY[]::integer[];
