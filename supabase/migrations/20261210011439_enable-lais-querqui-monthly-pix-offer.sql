-- Libera o plano mensal CRM por R$ 69,90 no PIX para a master Lais Querqui
UPDATE public.corretor_studio_profiles
SET "hasMonthlyPixOffer" = true
WHERE id = 'fd63bafa-9a78-43fb-9311-f78b8cbfb667'
  AND "isMaster" = true;
