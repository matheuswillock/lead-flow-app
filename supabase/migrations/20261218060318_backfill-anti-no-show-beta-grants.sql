-- Cadastra a feature e libera o beta para masters com CRM ativo no momento da migration.
DO $$
DECLARE
  crm_feature_id uuid;
  anti_no_show_feature_id uuid;
BEGIN
  SELECT id
  INTO crm_feature_id
  FROM public.backoffice_features
  WHERE slug = 'crm';

  IF crm_feature_id IS NULL THEN
    RAISE EXCEPTION 'Feature CRM não encontrada; não é possível cadastrar Anti no-show';
  END IF;

  INSERT INTO public.backoffice_features (
    id,
    slug,
    name,
    description,
    "parentId",
    "productSlug",
    "accessMode",
    "defaultAccessLevel",
    "betaEnabled",
    "waitlist_enabled",
    "charge_during_beta",
    "inheritParentSettings",
    "billedSeparately",
    "isActive",
    "sortOrder",
    "createdAt",
    "updatedAt"
  )
  VALUES (
    gen_random_uuid(),
    'anti-no-show',
    'Anti no-show',
    NULL,
    crm_feature_id,
    'crm',
    'PAID',
    'FULL',
    true,
    false,
    false,
    false,
    true,
    true,
    45,
    now(),
    now()
  )
  ON CONFLICT (slug) DO UPDATE
  SET
    name = EXCLUDED.name,
    "parentId" = EXCLUDED."parentId",
    "productSlug" = EXCLUDED."productSlug",
    "accessMode" = EXCLUDED."accessMode",
    "defaultAccessLevel" = EXCLUDED."defaultAccessLevel",
    "betaEnabled" = EXCLUDED."betaEnabled",
    "waitlist_enabled" = EXCLUDED."waitlist_enabled",
    "charge_during_beta" = EXCLUDED."charge_during_beta",
    "inheritParentSettings" = EXCLUDED."inheritParentSettings",
    "billedSeparately" = EXCLUDED."billedSeparately",
    "isActive" = EXCLUDED."isActive",
    "sortOrder" = EXCLUDED."sortOrder",
    "updatedAt" = now()
  RETURNING id INTO anti_no_show_feature_id;

  INSERT INTO public.backoffice_feature_grants (
    id,
    "featureId",
    "profileId",
    "grantType",
    "accessLevel",
    "betaTeamScope",
    "isActive",
    "createdAt",
    "updatedAt"
  )
  SELECT
    gen_random_uuid(),
    anti_no_show_feature_id,
    eligible.profile_id,
    'BETA',
    'FULL',
    'ALL_TEAMS',
    true,
    now(),
    now()
  FROM (
    SELECT DISTINCT p.id AS profile_id
    FROM public.corretor_studio_profiles p
    WHERE p."isMaster" = true
      AND p.role = 'manager'
      AND p."deletedAt" IS NULL
      AND (
        EXISTS (
          SELECT 1
          FROM public.corretor_studio_profile_subscriptions ps
          JOIN public.backoffice_products product
            ON product.id = ps."productId"
          WHERE ps."profileId" = p.id
            AND (
              p."subscriptionStatus" = 'active'
              OR ps."subscriptionStatus" = 'active'
            )
            AND product."featureSlugs" @> ARRAY['crm']::text[]
        )
        OR EXISTS (
          SELECT 1
          FROM public.backoffice_user_subscriptions us
          JOIN public.backoffice_products product
            ON product.id = us."productId"
          WHERE us."profileId" = p.id
            AND us.status = 'active'
            AND us."startDate" <= now()
            AND (us."endDate" IS NULL OR us."endDate" >= now())
            AND product."featureSlugs" @> ARRAY['crm']::text[]
        )
      )
  ) eligible
  ON CONFLICT ("featureId", "profileId", "grantType") DO UPDATE
  SET
    "accessLevel" = EXCLUDED."accessLevel",
    "betaTeamScope" = EXCLUDED."betaTeamScope",
    "isActive" = true,
    "updatedAt" = now();
END $$;
