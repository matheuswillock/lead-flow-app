DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_type t
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE n.nspname = 'public'
      AND t.typname = 'backoffice_event_notifier_delivery_status'
  ) THEN
    CREATE TYPE "public"."backoffice_event_notifier_delivery_status" AS ENUM (
      'pending',
      'processing',
      'sent',
      'failed'
    );
  END IF;
END
$$;

CREATE TABLE IF NOT EXISTS "public"."backoffice_event_notifier_configs" (
  "id" uuid NOT NULL,
  "event_key" text NOT NULL,
  "is_enabled" boolean NOT NULL DEFAULT false,
  "webhook_url" text,
  "signing_secret_cipher" text,
  "signing_secret_preview" text,
  "body_template" text NOT NULL,
  "updated_by_backoffice_user_id" uuid,
  "created_at" timestamp(6) with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" timestamp(6) with time zone NOT NULL,
  CONSTRAINT "backoffice_event_notifier_configs_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "backoffice_event_notifier_configs_event_key_key"
  ON "public"."backoffice_event_notifier_configs" USING btree ("event_key");

CREATE TABLE IF NOT EXISTS "public"."backoffice_event_notifier_deliveries" (
  "id" uuid NOT NULL,
  "event_key" text NOT NULL,
  "idempotency_key" text NOT NULL,
  "sale_origin" text NOT NULL,
  "status" "public"."backoffice_event_notifier_delivery_status" NOT NULL DEFAULT 'pending'::"public"."backoffice_event_notifier_delivery_status",
  "target_url" text NOT NULL,
  "payload" jsonb NOT NULL,
  "attempt_count" integer NOT NULL DEFAULT 0,
  "last_status_code" integer,
  "last_response_body" text,
  "last_error" text,
  "next_attempt_at" timestamp(6) with time zone,
  "sent_at" timestamp(6) with time zone,
  "created_at" timestamp(6) with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" timestamp(6) with time zone NOT NULL,
  CONSTRAINT "backoffice_event_notifier_deliveries_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "backoffice_event_notifier_deliveries_idempotency_key_key"
  ON "public"."backoffice_event_notifier_deliveries" USING btree ("idempotency_key");

CREATE INDEX IF NOT EXISTS "backoffice_event_notifier_deliveries_status_next_idx"
  ON "public"."backoffice_event_notifier_deliveries" USING btree ("status", "next_attempt_at");

CREATE INDEX IF NOT EXISTS "backoffice_event_notifier_deliveries_event_created_idx"
  ON "public"."backoffice_event_notifier_deliveries" USING btree ("event_key", "created_at" DESC);
