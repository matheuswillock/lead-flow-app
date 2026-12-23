-- Quem sai do time (qualquer caminho de exclusão do vínculo) perde as conexões MCP que davam
-- acesso àquele time. Conexão com outro time ativo: revoga a conexão inteira, o usuário autoriza de novo.
-- Colunas físicas: tabelas com nome @@map; campos sem @map usam camelCase literal.

CREATE OR REPLACE FUNCTION public.revoke_mcp_grants_on_team_member_delete()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  UPDATE public.corretor_studio_team_mcp_oauth_grants
  SET "revokedAt" = now()
  WHERE "profileId" = OLD."profileId"
    AND "revokedAt" IS NULL
    AND ("teamId" = OLD."teamId" OR OLD."teamId" = ANY ("teamIds"));
  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS corretor_studio_team_members_revoke_mcp_grants
  ON public.corretor_studio_team_members;

CREATE TRIGGER corretor_studio_team_members_revoke_mcp_grants
  AFTER DELETE ON public.corretor_studio_team_members
  FOR EACH ROW
  EXECUTE FUNCTION public.revoke_mcp_grants_on_team_member_delete();
