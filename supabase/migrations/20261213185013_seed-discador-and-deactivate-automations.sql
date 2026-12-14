-- Cria a feature Discador em modo "Em breve e Lista de espera"
-- e desativa a feature Automações (crm-automations) para não aparecer nos sidebars.

INSERT INTO "public"."backoffice_features" (
  "id",
  "slug",
  "name",
  "description",
  "parentId",
  "productSlug",
  "accessMode",
  "defaultAccessLevel",
  "betaEnabled",
  "waitlist_enabled",
  "inheritParentSettings",
  "billedSeparately",
  "isActive",
  "sortOrder",
  "createdAt",
  "updatedAt"
)
SELECT
  gen_random_uuid(),
  'discador',
  'Discador',
  'Discador nativo integrado ao CRM para acelerar ligações, registrar histórico automático e priorizar atendimentos.',
  (SELECT "id" FROM "public"."backoffice_features" WHERE "slug" = 'crm'),
  'crm',
  'PAID',
  'FULL',
  false,
  true,
  false,
  false,
  true,
  15,
  now(),
  now()
ON CONFLICT ("slug") DO UPDATE
SET
  "name" = EXCLUDED."name",
  "description" = EXCLUDED."description",
  "waitlist_enabled" = true,
  "betaEnabled" = false,
  "inheritParentSettings" = false,
  "isActive" = true,
  "updatedAt" = now();

DO $$
DECLARE
  v_feature_id uuid;
BEGIN
  SELECT "id" INTO v_feature_id
  FROM "public"."backoffice_features"
  WHERE "slug" = 'discador';

  IF v_feature_id IS NOT NULL THEN
    INSERT INTO "public"."backoffice_feature_access_rules" (
      "id",
      "featureId",
      "principal",
      "accessLevel",
      "createdAt",
      "updatedAt"
    )
    VALUES
      (gen_random_uuid(), v_feature_id, 'MASTER', 'FULL', now(), now()),
      (gen_random_uuid(), v_feature_id, 'MANAGER', 'FULL', now(), now()),
      (gen_random_uuid(), v_feature_id, 'BACKOFFICE', 'NONE', now(), now()),
      (gen_random_uuid(), v_feature_id, 'OPERATOR', 'NONE', now(), now()),
      (gen_random_uuid(), v_feature_id, 'SDR', 'NONE', now(), now()),
      (gen_random_uuid(), v_feature_id, 'CLOSER', 'NONE', now(), now()),
      (gen_random_uuid(), v_feature_id, 'CAN_MANAGE_TEAMS', 'NONE', now(), now()),
      (gen_random_uuid(), v_feature_id, 'CAN_CREATE_USERS', 'NONE', now(), now())
    ON CONFLICT ("featureId", "principal") DO UPDATE
    SET
      "accessLevel" = EXCLUDED."accessLevel",
      "updatedAt" = now();
  END IF;
END
$$;

UPDATE "public"."backoffice_features"
SET
  "isActive" = false,
  "updatedAt" = now()
WHERE "slug" = 'crm-automations';
