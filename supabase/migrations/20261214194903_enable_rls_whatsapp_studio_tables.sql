-- Habilita RLS nas tabelas do WhatsApp Studio (Backoffice e Time).
-- Nenhuma delas é acessada diretamente pelo browser via PostgREST/Realtime;
-- o acesso permanece exclusivo via backend (Prisma/service role).

ALTER TABLE "public"."backoffice_whatsapp_studio_configs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."team_whatsapp_connections" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."whatsapp_studio_conversations" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."whatsapp_studio_messages" ENABLE ROW LEVEL SECURITY;
