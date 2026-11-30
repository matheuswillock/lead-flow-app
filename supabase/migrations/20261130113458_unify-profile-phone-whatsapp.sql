BEGIN;

-- Preserve the existing Profile.phone whenever it already contains a value.
-- The legacy WhatsApp number is copied only into an empty phone field.
UPDATE "public"."corretor_studio_profiles"
SET "phone" = "whatsappPhone"
WHERE NULLIF(BTRIM("phone"), '') IS NULL
  AND NULLIF(BTRIM("whatsappPhone"), '') IS NOT NULL;

-- whatsappPhoneVerifiedAt certified the legacy whatsappPhone, not necessarily
-- Profile.phone. Keep that verification only when both numbers normalize to
-- the same digits (including the Brazilian local-number convention).
WITH raw_numbers AS (
  SELECT
    "id",
    "whatsappPhoneVerifiedAt" AS verified_at,
    BTRIM("phone") AS phone_value,
    BTRIM("whatsappPhone") AS whatsapp_value,
    NULLIF(REGEXP_REPLACE(BTRIM("phone"), '[^0-9]', '', 'g'), '') AS phone_digits,
    NULLIF(REGEXP_REPLACE(BTRIM("whatsappPhone"), '[^0-9]', '', 'g'), '') AS whatsapp_digits
  FROM "public"."corretor_studio_profiles"
), normalized_numbers AS (
  SELECT
    "id",
    verified_at,
    CASE
      WHEN NULLIF(phone_value, '') IS NULL OR phone_digits IS NULL THEN NULL
      WHEN LEFT(phone_value, 1) = '+' THEN phone_digits
      WHEN LEFT(phone_digits, 2) = '55' AND LENGTH(phone_digits) >= 12 THEN phone_digits
      WHEN LENGTH(phone_digits) IN (10, 11) THEN '55' || phone_digits
      ELSE phone_digits
    END AS normalized_phone,
    CASE
      WHEN NULLIF(whatsapp_value, '') IS NULL OR whatsapp_digits IS NULL THEN NULL
      WHEN LEFT(whatsapp_value, 1) = '+' THEN whatsapp_digits
      WHEN LEFT(whatsapp_digits, 2) = '55' AND LENGTH(whatsapp_digits) >= 12 THEN whatsapp_digits
      WHEN LENGTH(whatsapp_digits) IN (10, 11) THEN '55' || whatsapp_digits
      ELSE whatsapp_digits
    END AS normalized_whatsapp
  FROM raw_numbers
)
UPDATE "public"."corretor_studio_profiles" AS profile
SET "whatsappPhoneVerifiedAt" = NULL
FROM normalized_numbers AS normalized
WHERE profile."id" = normalized."id"
  AND normalized.verified_at IS NOT NULL
  AND (
    normalized.normalized_phone IS NULL
    OR normalized.normalized_whatsapp IS NULL
    OR normalized.normalized_phone <> normalized.normalized_whatsapp
  );

ALTER TABLE "public"."corretor_studio_profiles" DROP COLUMN "whatsappPhone";

COMMIT;
