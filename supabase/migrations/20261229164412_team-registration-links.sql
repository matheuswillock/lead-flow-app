-- Identificação visual do time e autocadastro de funcionários por link.
-- Preencher o link só cria um pedido; acesso e cobrança acontecem na aprovação do gestor.
-- Rollback: DROP TABLE public.team_registration_requests, public.team_registration_links;
--           DROP TYPE public.team_registration_request_status;
--           ALTER TABLE public.corretor_studio_teams DROP COLUMN color, DROP COLUMN icon;

ALTER TABLE public.corretor_studio_teams
  ADD COLUMN IF NOT EXISTS "color" text,
  ADD COLUMN IF NOT EXISTS "icon" text;

DO $$
BEGIN
  CREATE TYPE public.team_registration_request_status AS ENUM ('pending', 'approved', 'rejected');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END
$$;

CREATE TABLE IF NOT EXISTS public.team_registration_links (
  "id" uuid NOT NULL,
  "token" text NOT NULL,
  "account_id" uuid NOT NULL,
  "team_id" uuid NOT NULL,
  "created_by_profile_id" uuid,
  "expires_at" timestamptz(6) NOT NULL,
  "canceled_at" timestamptz(6),
  "created_at" timestamptz(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "team_registration_links_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "team_registration_links_team_id_fkey" FOREIGN KEY ("team_id")
    REFERENCES public.corretor_studio_teams("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS public.team_registration_requests (
  "id" uuid NOT NULL,
  "link_id" uuid NOT NULL,
  "account_id" uuid NOT NULL,
  "team_id" uuid NOT NULL,
  "full_name" text NOT NULL,
  "email" text NOT NULL,
  "phone" text NOT NULL,
  "status" public.team_registration_request_status NOT NULL DEFAULT 'pending',
  "reviewed_by_profile_id" uuid,
  "reviewed_at" timestamptz(6),
  "created_at" timestamptz(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "team_registration_requests_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "team_registration_requests_link_id_fkey" FOREIGN KEY ("link_id")
    REFERENCES public.team_registration_links("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "team_registration_requests_team_id_fkey" FOREIGN KEY ("team_id")
    REFERENCES public.corretor_studio_teams("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "team_registration_links_token_key"
  ON public.team_registration_links ("token");
CREATE INDEX IF NOT EXISTS "team_registration_links_account_expires_idx"
  ON public.team_registration_links ("account_id", "expires_at");
CREATE INDEX IF NOT EXISTS "team_registration_links_team_idx"
  ON public.team_registration_links ("team_id");
CREATE INDEX IF NOT EXISTS "team_registration_requests_account_status_idx"
  ON public.team_registration_requests ("account_id", "status", "created_at");
CREATE INDEX IF NOT EXISTS "team_registration_requests_link_idx"
  ON public.team_registration_requests ("link_id");
CREATE INDEX IF NOT EXISTS "team_registration_requests_team_idx"
  ON public.team_registration_requests ("team_id");

-- Dois envios simultâneos do mesmo e-mail para o mesmo time viram um pedido só.
CREATE UNIQUE INDEX IF NOT EXISTS "team_registration_requests_pending_email_key"
  ON public.team_registration_requests ("team_id", "email")
  WHERE "status" = 'pending';

-- Guardam token e dados pessoais: só o servidor (service_role) lê e grava.
ALTER TABLE public.team_registration_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.team_registration_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.team_registration_links FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.team_registration_requests FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.team_registration_links TO service_role;
GRANT ALL ON TABLE public.team_registration_requests TO service_role;

DROP POLICY IF EXISTS "team_registration_links_service_role_only" ON public.team_registration_links;
CREATE POLICY "team_registration_links_service_role_only"
  ON public.team_registration_links
  FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "team_registration_requests_service_role_only" ON public.team_registration_requests;
CREATE POLICY "team_registration_requests_service_role_only"
  ON public.team_registration_requests
  FOR ALL TO service_role USING (true) WITH CHECK (true);
