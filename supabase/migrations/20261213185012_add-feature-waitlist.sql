-- Adiciona suporte ao estado "Em breve e Lista de espera" nas funcionalidades do Backoffice
-- e cria a tabela dedicada de inscritos na lista de espera.

ALTER TABLE "public"."backoffice_features"
  ADD COLUMN IF NOT EXISTS "waitlist_enabled" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS "public"."backoffice_feature_waitlist_entries" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "feature_id" UUID NOT NULL,
  "profile_id" UUID NOT NULL,
  "team_id" UUID,
  "team_name" TEXT,
  "account_name" TEXT,
  "requester_role" VARCHAR(20) NOT NULL,
  "contact_phone" TEXT,
  "notes" TEXT,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "backoffice_feature_waitlist_entries_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "backoffice_feature_waitlist_entries_feature_profile_key"
  ON "public"."backoffice_feature_waitlist_entries" USING btree ("feature_id", "profile_id");

CREATE INDEX IF NOT EXISTS "backoffice_feature_waitlist_entries_feature_created_idx"
  ON "public"."backoffice_feature_waitlist_entries" USING btree ("feature_id", "created_at" DESC);

CREATE INDEX IF NOT EXISTS "backoffice_feature_waitlist_entries_profile_idx"
  ON "public"."backoffice_feature_waitlist_entries" USING btree ("profile_id");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'backoffice_feature_waitlist_entries_feature_id_fkey'
  ) THEN
    ALTER TABLE "public"."backoffice_feature_waitlist_entries"
      ADD CONSTRAINT "backoffice_feature_waitlist_entries_feature_id_fkey"
      FOREIGN KEY ("feature_id")
      REFERENCES "public"."backoffice_features"("id")
      ON DELETE CASCADE
      ON UPDATE CASCADE;
  END IF;
END
$$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'backoffice_feature_waitlist_entries_profile_id_fkey'
  ) THEN
    ALTER TABLE "public"."backoffice_feature_waitlist_entries"
      ADD CONSTRAINT "backoffice_feature_waitlist_entries_profile_id_fkey"
      FOREIGN KEY ("profile_id")
      REFERENCES "public"."corretor_studio_profiles"("id")
      ON DELETE CASCADE
      ON UPDATE CASCADE;
  END IF;
END
$$;

ALTER TABLE "public"."backoffice_feature_waitlist_entries" ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'backoffice_feature_waitlist_entries'
      AND policyname = 'backoffice_feature_waitlist_entries_backoffice_all'
  ) THEN
    CREATE POLICY "backoffice_feature_waitlist_entries_backoffice_all"
      ON "public"."backoffice_feature_waitlist_entries"
      FOR ALL
      TO authenticated
      USING (public.is_active_backoffice_user())
      WITH CHECK (public.is_active_backoffice_user());
  END IF;
END
$$;
