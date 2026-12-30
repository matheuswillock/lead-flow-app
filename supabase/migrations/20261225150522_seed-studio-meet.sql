-- Seed feature Beta gratuita: Studio Meet (LiveKit)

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
VALUES (
  gen_random_uuid(),
  'studio-meet',
  'Studio Meet',
  'Sala de videochamadas própria do Corretor Studio com entrada por link, moderação e integração com a agenda.',
  NULL,
  NULL,
  'ADDON',
  'FULL',
  true,
  false,
  false,
  false,
  true,
  178,
  now(),
  now()
)
ON CONFLICT ("slug") DO UPDATE
SET
  "name" = EXCLUDED."name",
  "description" = EXCLUDED."description",
  "accessMode" = 'ADDON',
  "defaultAccessLevel" = 'FULL',
  "betaEnabled" = true,
  "waitlist_enabled" = false,
  "inheritParentSettings" = false,
  "isActive" = true,
  "updatedAt" = now();

DO $$
DECLARE
  v_feature_id uuid;
BEGIN
  SELECT "id" INTO v_feature_id
  FROM "public"."backoffice_features"
  WHERE "slug" = 'studio-meet';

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
      (gen_random_uuid(), v_feature_id, 'BACKOFFICE', 'FULL', now(), now()),
      (gen_random_uuid(), v_feature_id, 'OPERATOR', 'FULL', now(), now()),
      (gen_random_uuid(), v_feature_id, 'SDR', 'FULL', now(), now()),
      (gen_random_uuid(), v_feature_id, 'CLOSER', 'FULL', now(), now()),
      (gen_random_uuid(), v_feature_id, 'CAN_MANAGE_TEAMS', 'FULL', now(), now()),
      (gen_random_uuid(), v_feature_id, 'CAN_CREATE_USERS', 'FULL', now(), now())
    ON CONFLICT ("featureId", "principal") DO UPDATE
    SET
      "accessLevel" = EXCLUDED."accessLevel",
      "updatedAt" = now();
  END IF;
END
$$;
