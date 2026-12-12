-- BackofficeProduct.backofficeOnly: produto vendido só por adesão criada no backoffice
-- (nunca elegível a default nem oferecido no self-checkout público).
ALTER TABLE IF EXISTS public.backoffice_products
  ADD COLUMN IF NOT EXISTS "backofficeOnly" BOOLEAN NOT NULL DEFAULT false;
