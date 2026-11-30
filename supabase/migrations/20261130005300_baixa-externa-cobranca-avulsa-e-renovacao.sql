-- Baixa externa da cobrança avulsa do backoffice e da cobrança Asaas sem registro local
-- (renovação recorrente da assinatura). Idempotente.

ALTER TABLE "public"."backoffice_payments"
  ADD COLUMN IF NOT EXISTS "externalPayment" jsonb;

CREATE TABLE IF NOT EXISTS "public"."invoice_external_payments" (
  "id" uuid NOT NULL,
  "profile_id" uuid NOT NULL,
  "asaas_payment_id" text NOT NULL,
  "asaas_account" "public"."asaas_account" NOT NULL DEFAULT 'primary'::"public"."asaas_account",
  "reference" text NOT NULL,
  "proof_url" text,
  "operator_id" text NOT NULL,
  "paid_at" timestamp(6) with time zone NOT NULL,
  "amount" numeric(12, 2) NOT NULL,
  "due_date" timestamp(6) with time zone,
  "description" text,
  "asaas_subscription_id" text,
  "created_at" timestamp(6) with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "invoice_external_payments_pkey" PRIMARY KEY ("id")
);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'invoice_external_payments_profile_id_fkey'
      AND conrelid = '"public"."invoice_external_payments"'::regclass
  ) THEN
    ALTER TABLE "public"."invoice_external_payments"
      ADD CONSTRAINT "invoice_external_payments_profile_id_fkey"
      FOREIGN KEY ("profile_id") REFERENCES "public"."corretor_studio_profiles" ("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END
$$;

CREATE UNIQUE INDEX IF NOT EXISTS "invoice_external_payments_asaas_payment_account_key"
  ON "public"."invoice_external_payments" USING btree ("asaas_payment_id", "asaas_account");

CREATE INDEX IF NOT EXISTS "invoice_external_payments_profile_idx"
  ON "public"."invoice_external_payments" USING btree ("profile_id");

-- Mesmo padrão de billing_grace_payments: tabela só acessível por service_role, com RLS.
ALTER TABLE "public"."invoice_external_payments" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE "public"."invoice_external_payments" FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE "public"."invoice_external_payments" TO service_role;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'invoice_external_payments'
      AND policyname = 'invoice_external_payments_service_role_only'
  ) THEN
    CREATE POLICY "invoice_external_payments_service_role_only"
      ON "public"."invoice_external_payments"
      FOR ALL TO service_role USING (true) WITH CHECK (true);
  END IF;
END
$$;
