-- Profile.hasMonthlyPixOffer: master liberado no backoffice para plano mensal CRM a R$ 69,90 no PIX
ALTER TABLE IF EXISTS public.corretor_studio_profiles
  ADD COLUMN IF NOT EXISTS "hasMonthlyPixOffer" BOOLEAN NOT NULL DEFAULT false;

-- Liberação inicial solicitada para a master Lais Querqui
UPDATE public.corretor_studio_profiles
SET "hasMonthlyPixOffer" = true
WHERE "isMaster" = true
  AND lower(coalesce("fullName", '')) LIKE '%lais%querqui%';
