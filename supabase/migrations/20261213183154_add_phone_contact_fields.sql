ALTER TABLE "corretor_studio_profiles"
  ADD COLUMN "phoneCountry" VARCHAR(2),
  ADD COLUMN "phoneE164" VARCHAR(16);
ALTER TABLE "backoffice_clients"
  ADD COLUMN "phoneCountry" VARCHAR(2),
  ADD COLUMN "phoneE164" VARCHAR(16);
ALTER TABLE "backoffice_leads"
  ADD COLUMN "phoneCountry" VARCHAR(2),
  ADD COLUMN "phoneE164" VARCHAR(16);
ALTER TABLE "backoffice_adhesions"
  ADD COLUMN "phoneCountry" VARCHAR(2),
  ADD COLUMN "phoneE164" VARCHAR(16);
ALTER TABLE "backoffice_adhesion_payments"
  ADD COLUMN "payer_cellphone_country" VARCHAR(2),
  ADD COLUMN "payer_cellphone_e164" VARCHAR(16);
ALTER TABLE "corretor_studio_leads"
  ADD COLUMN "phoneCountry" VARCHAR(2),
  ADD COLUMN "phoneE164" VARCHAR(16);
ALTER TABLE "corretor_studio_pending_operators"
  ADD COLUMN "phoneCountry" VARCHAR(2),
  ADD COLUMN "phoneE164" VARCHAR(16);
ALTER TABLE "bethania_verification_challenges"
  ADD COLUMN "phoneCountry" VARCHAR(2),
  ADD COLUMN "phoneE164" VARCHAR(16);
ALTER TABLE "bethania_outbox"
  ADD COLUMN "phoneCountry" VARCHAR(2),
  ADD COLUMN "phoneE164" VARCHAR(16);
ALTER TABLE "backoffice_bot_channels"
  ADD COLUMN "phoneNumberCountry" VARCHAR(2),
  ADD COLUMN "phoneNumberE164" VARCHAR(16);
ALTER TABLE "backoffice_lead_extraction_results"
  ADD COLUMN "phoneCountry" VARCHAR(2),
  ADD COLUMN "phoneE164" VARCHAR(16);
ALTER TABLE "team_whatsapp_connections"
  ADD COLUMN "phoneNumberCountry" VARCHAR(2),
  ADD COLUMN "phoneNumberE164" VARCHAR(16);

WITH normalized AS (
  SELECT id, regexp_replace(phone, '\D', '', 'g') AS digits
  FROM "corretor_studio_profiles"
  WHERE phone IS NOT NULL AND btrim(phone) <> ''
)
UPDATE "corretor_studio_profiles" AS target
SET "phoneCountry" = 'BR',
    "phoneE164" = CASE
      WHEN digits ~ '^55[0-9]{10,11}$' THEN '+' || digits
      WHEN digits ~ '^[0-9]{10,11}$' THEN '+55' || digits
      ELSE NULL
    END
FROM normalized
WHERE target.id = normalized.id;

WITH normalized AS (
  SELECT id, regexp_replace(phone, '\D', '', 'g') AS digits
  FROM "backoffice_clients"
  WHERE phone IS NOT NULL AND btrim(phone) <> ''
)
UPDATE "backoffice_clients" AS target
SET "phoneCountry" = 'BR',
    "phoneE164" = CASE
      WHEN digits ~ '^55[0-9]{10,11}$' THEN '+' || digits
      WHEN digits ~ '^[0-9]{10,11}$' THEN '+55' || digits
      ELSE NULL
    END
FROM normalized
WHERE target.id = normalized.id;

WITH normalized AS (
  SELECT id, regexp_replace(phone, '\D', '', 'g') AS digits
  FROM "backoffice_leads"
  WHERE phone IS NOT NULL AND btrim(phone) <> ''
)
UPDATE "backoffice_leads" AS target
SET "phoneCountry" = 'BR',
    "phoneE164" = CASE
      WHEN digits ~ '^55[0-9]{10,11}$' THEN '+' || digits
      WHEN digits ~ '^[0-9]{10,11}$' THEN '+55' || digits
      ELSE NULL
    END
FROM normalized
WHERE target.id = normalized.id;

WITH normalized AS (
  SELECT id, regexp_replace(phone, '\D', '', 'g') AS digits
  FROM "backoffice_adhesions"
  WHERE phone IS NOT NULL AND btrim(phone) <> ''
)
UPDATE "backoffice_adhesions" AS target
SET "phoneCountry" = 'BR',
    "phoneE164" = CASE
      WHEN digits ~ '^55[0-9]{10,11}$' THEN '+' || digits
      WHEN digits ~ '^[0-9]{10,11}$' THEN '+55' || digits
      ELSE NULL
    END
FROM normalized
WHERE target.id = normalized.id;

WITH normalized AS (
  SELECT id, regexp_replace(payer_cellphone, '\D', '', 'g') AS digits
  FROM "backoffice_adhesion_payments"
  WHERE payer_cellphone IS NOT NULL AND btrim(payer_cellphone) <> ''
)
UPDATE "backoffice_adhesion_payments" AS target
SET payer_cellphone_country = 'BR',
    payer_cellphone_e164 = CASE
      WHEN digits ~ '^55[0-9]{10,11}$' THEN '+' || digits
      WHEN digits ~ '^[0-9]{10,11}$' THEN '+55' || digits
      ELSE NULL
    END
FROM normalized
WHERE target.id = normalized.id;

WITH normalized AS (
  SELECT id, regexp_replace(phone, '\D', '', 'g') AS digits
  FROM "corretor_studio_leads"
  WHERE phone IS NOT NULL AND btrim(phone) <> ''
)
UPDATE "corretor_studio_leads" AS target
SET "phoneCountry" = 'BR',
    "phoneE164" = CASE
      WHEN digits ~ '^55[0-9]{10,11}$' THEN '+' || digits
      WHEN digits ~ '^[0-9]{10,11}$' THEN '+55' || digits
      ELSE NULL
    END
FROM normalized
WHERE target.id = normalized.id;

WITH normalized AS (
  SELECT id, regexp_replace(phone, '\D', '', 'g') AS digits
  FROM "corretor_studio_pending_operators"
  WHERE phone IS NOT NULL AND btrim(phone) <> ''
)
UPDATE "corretor_studio_pending_operators" AS target
SET "phoneCountry" = 'BR',
    "phoneE164" = CASE
      WHEN digits ~ '^55[0-9]{10,11}$' THEN '+' || digits
      WHEN digits ~ '^[0-9]{10,11}$' THEN '+55' || digits
      ELSE NULL
    END
FROM normalized
WHERE target.id = normalized.id;

WITH normalized AS (
  SELECT id, regexp_replace(phone, '\D', '', 'g') AS digits
  FROM "bethania_verification_challenges"
  WHERE phone IS NOT NULL AND btrim(phone) <> ''
)
UPDATE "bethania_verification_challenges" AS target
SET "phoneCountry" = 'BR',
    "phoneE164" = CASE
      WHEN digits ~ '^55[0-9]{10,11}$' THEN '+' || digits
      WHEN digits ~ '^[0-9]{10,11}$' THEN '+55' || digits
      ELSE NULL
    END
FROM normalized
WHERE target.id = normalized.id;

WITH normalized AS (
  SELECT id, regexp_replace(phone, '\D', '', 'g') AS digits
  FROM "bethania_outbox"
  WHERE phone IS NOT NULL AND btrim(phone) <> ''
)
UPDATE "bethania_outbox" AS target
SET "phoneCountry" = 'BR',
    "phoneE164" = CASE
      WHEN digits ~ '^55[0-9]{10,11}$' THEN '+' || digits
      WHEN digits ~ '^[0-9]{10,11}$' THEN '+55' || digits
      ELSE NULL
    END
FROM normalized
WHERE target.id = normalized.id;

WITH normalized AS (
  SELECT id, regexp_replace("phoneNumber", '\D', '', 'g') AS digits
  FROM "backoffice_bot_channels"
  WHERE "phoneNumber" IS NOT NULL AND btrim("phoneNumber") <> ''
)
UPDATE "backoffice_bot_channels" AS target
SET "phoneNumberCountry" = 'BR',
    "phoneNumberE164" = CASE
      WHEN digits ~ '^55[0-9]{10,11}$' THEN '+' || digits
      WHEN digits ~ '^[0-9]{10,11}$' THEN '+55' || digits
      ELSE NULL
    END
FROM normalized
WHERE target.id = normalized.id;

WITH normalized AS (
  SELECT id, regexp_replace(phone, '\D', '', 'g') AS digits
  FROM "backoffice_lead_extraction_results"
  WHERE phone IS NOT NULL AND btrim(phone) <> ''
)
UPDATE "backoffice_lead_extraction_results" AS target
SET "phoneCountry" = 'BR',
    "phoneE164" = CASE
      WHEN digits ~ '^55[0-9]{10,11}$' THEN '+' || digits
      WHEN digits ~ '^[0-9]{10,11}$' THEN '+55' || digits
      ELSE NULL
    END
FROM normalized
WHERE target.id = normalized.id;

WITH normalized AS (
  SELECT id, regexp_replace("phoneNumber", '\D', '', 'g') AS digits
  FROM "team_whatsapp_connections"
  WHERE "phoneNumber" IS NOT NULL AND btrim("phoneNumber") <> ''
)
UPDATE "team_whatsapp_connections" AS target
SET "phoneNumberCountry" = 'BR',
    "phoneNumberE164" = CASE
      WHEN digits ~ '^55[0-9]{10,11}$' THEN '+' || digits
      WHEN digits ~ '^[0-9]{10,11}$' THEN '+55' || digits
      ELSE NULL
    END
FROM normalized
WHERE target.id = normalized.id;
