-- Migration de dados idempotente: habilita o produto e os entitlements do Discador (Fase 1).
-- Não altera nenhuma outra feature existente.

INSERT INTO "public"."backoffice_products" (
  "id",
  "name",
  "featureSlugs",
  "description",
  "type",
  "billingMode",
  "priceMonthly",
  "priceQuarterly",
  "priceSemiannual",
  "priceAnnual",
  "isDefault",
  "isActive",
  "backofficeOnly",
  "createdAt",
  "updatedAt"
)
SELECT
  gen_random_uuid(),
  'Discador',
  ARRAY['discador']::text[],
  'Discador nativo integrado ao CRM com gestão de ramais, monitoria e painel em tempo real.',
  'ADDON'::"backoffice_product_type",
  'RECURRING'::"backoffice_product_billing_mode",
  99.90,
  89.90,
  79.90,
  79.90,
  true,
  true,
  false,
  now(),
  now()
WHERE NOT EXISTS (
  SELECT 1
  FROM "public"."backoffice_products"
  WHERE 'discador' = ANY("featureSlugs")
);

UPDATE "public"."backoffice_features"
SET
  "accessMode" = 'ADDON'::"backoffice_feature_access_mode",
  "betaEnabled" = true,
  "waitlist_enabled" = false,
  "coming_soon_enabled" = false,
  "productSlug" = 'discador',
  "updatedAt" = now()
WHERE "slug" = 'discador';

INSERT INTO "public"."backoffice_feature_access_rules" (
  "id",
  "featureId",
  "principal",
  "accessLevel",
  "createdAt",
  "updatedAt"
)
SELECT
  gen_random_uuid(),
  f."id",
  p."principal"::"backoffice_access_principal",
  'FULL'::"backoffice_feature_access_level",
  now(),
  now()
FROM "public"."backoffice_features" f
CROSS JOIN (
  VALUES
    ('MASTER'),
    ('MANAGER'),
    ('BACKOFFICE'),
    ('OPERATOR'),
    ('SDR'),
    ('CLOSER')
) AS p("principal")
WHERE f."slug" = 'discador'
ON CONFLICT ("featureId", "principal") DO UPDATE
SET
  "accessLevel" = 'FULL'::"backoffice_feature_access_level",
  "updatedAt" = now();
