-- Donos do lead principal sincronizam só para a conversa em que ele é o lead principal
-- ("leadId"). Vínculos extras (tabela whatsapp_studio_conversation_leads) servem para
-- listagem e busca e nunca decidem o dono da conversa.
-- Reverte o alcance ampliado da migração 20261218120000; a tabela de vínculo continua.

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
