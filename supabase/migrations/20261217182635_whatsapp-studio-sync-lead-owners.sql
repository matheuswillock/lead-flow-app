-- ATENCAO: `bun run db:migrate:from-prisma` gera DROP dos triggers criados manualmente aqui.
-- Em migrations futuras geradas pelo Prisma, remova essas linhas (DROP TRIGGER / CREATE TRIGGER
-- desta migration) do SQL gerado antes de commitar.
--
-- Sincroniza o dono (SDR = "assignedTo", CLOSER = "closerId") do lead para as conversas
-- do WhatsApp Studio vinculadas a ele. O caminho inverso (conversa -> lead) e feito
-- pela aplicacao, na mesma transacao da escrita da conversa.

CREATE OR REPLACE FUNCTION public.whatsapp_studio_sync_conversation_owners_from_lead()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  UPDATE public.whatsapp_studio_conversations AS conversation
  SET "sdrProfileId" = NEW."assignedTo",
      "closerProfileId" = NEW."closerId"
  WHERE conversation."leadId" = NEW."id"
    AND (
      conversation."sdrProfileId" IS DISTINCT FROM NEW."assignedTo"
      OR conversation."closerProfileId" IS DISTINCT FROM NEW."closerId"
    );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS corretor_studio_leads_sync_whatsapp_owners
  ON public.corretor_studio_leads;
CREATE TRIGGER corretor_studio_leads_sync_whatsapp_owners
  AFTER UPDATE OF "assignedTo", "closerId" ON public.corretor_studio_leads
  FOR EACH ROW EXECUTE FUNCTION public.whatsapp_studio_sync_conversation_owners_from_lead();
