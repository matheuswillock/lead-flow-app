-- Reconcilia `supabase_migrations.schema_migrations.statements` da migration
-- `20260527182417` para incluir o safety guard de `priceAnnual` já presente no
-- arquivo do repositório, permitindo que novas branches/resets no Supabase
-- reproduzam o histórico desde o início sem falhar antes da `20260527201732`.
DO $$
BEGIN
  IF to_regclass('supabase_migrations.schema_migrations') IS NOT NULL THEN
    UPDATE supabase_migrations.schema_migrations
    SET statements = ARRAY[
      E'ALTER TABLE "backoffice_products"\n  ADD COLUMN IF NOT EXISTS "priceAnnual" DECIMAL(10,2)'
    ] || statements
    WHERE version = '20260527182417'
      AND statements IS NOT NULL
      AND array_to_string(statements, E'\n') NOT LIKE '%ADD COLUMN IF NOT EXISTS "priceAnnual"%';
  END IF;
END
$$;
