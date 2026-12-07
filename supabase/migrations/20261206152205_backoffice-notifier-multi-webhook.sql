-- Evolui o Notificador de Eventos do Backoffice para suportar múltiplos webhooks por evento
-- e vincular cada entrega à configuração de origem preservando o histórico (ON DELETE SET NULL).

DROP INDEX IF EXISTS "public"."backoffice_event_notifier_configs_event_key_key";

ALTER TABLE "public"."backoffice_event_notifier_configs"
  ADD COLUMN IF NOT EXISTS "name" text NOT NULL DEFAULT 'Webhook principal';

CREATE INDEX IF NOT EXISTS "backoffice_event_notifier_configs_event_key_idx"
  ON "public"."backoffice_event_notifier_configs" USING btree ("event_key");

ALTER TABLE "public"."backoffice_event_notifier_deliveries"
  ADD COLUMN IF NOT EXISTS "config_id" uuid,
  ADD COLUMN IF NOT EXISTS "config_name" text;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'backoffice_event_notifier_deliveries_config_id_fkey'
  ) THEN
    ALTER TABLE "public"."backoffice_event_notifier_deliveries"
      ADD CONSTRAINT "backoffice_event_notifier_deliveries_config_id_fkey"
      FOREIGN KEY ("config_id")
      REFERENCES "public"."backoffice_event_notifier_configs"("id")
      ON DELETE SET NULL
      ON UPDATE CASCADE;
  END IF;
END
$$;

CREATE INDEX IF NOT EXISTS "backoffice_event_notifier_deliveries_config_idx"
  ON "public"."backoffice_event_notifier_deliveries" USING btree ("config_id");
