ALTER TABLE public.backoffice_features
  ADD COLUMN IF NOT EXISTS coming_soon_enabled boolean NOT NULL DEFAULT false;

UPDATE public.backoffice_features
SET coming_soon_enabled = true
WHERE waitlist_enabled = true;
