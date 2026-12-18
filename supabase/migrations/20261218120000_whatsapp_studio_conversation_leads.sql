-- Vínculo N:N entre conversa do WhatsApp Studio e leads: o mesmo contato pode ter cards
-- em etapas diferentes do pipeline. `whatsapp_studio_conversations."leadId"` continua
-- como lead principal (badge, etiquetas, donos da conversa e "Sem lead").
-- Idempotente: pode ser reaplicada sem efeito colateral.

CREATE TABLE IF NOT EXISTS public.whatsapp_studio_conversation_leads (
  "conversationId" uuid NOT NULL REFERENCES public.whatsapp_studio_conversations(id) ON DELETE CASCADE,
  "leadId" uuid NOT NULL REFERENCES public.corretor_studio_leads(id) ON DELETE CASCADE,
  "teamId" uuid NOT NULL REFERENCES public.corretor_studio_teams(id) ON DELETE CASCADE,
  "createdAt" timestamptz(6) NOT NULL DEFAULT now(),
  PRIMARY KEY ("conversationId", "leadId")
);

CREATE INDEX IF NOT EXISTS whatsapp_studio_conversation_leads_team_lead_idx
  ON public.whatsapp_studio_conversation_leads ("teamId", "leadId");

-- Mesmo padrão das demais tabelas do WhatsApp Studio: acesso só pelo backend.
ALTER TABLE public.whatsapp_studio_conversation_leads ENABLE ROW LEVEL SECURITY;

-- Backfill: cada conversa já vinculada passa a ter o seu lead principal na tabela nova.
INSERT INTO public.whatsapp_studio_conversation_leads ("conversationId", "leadId", "teamId")
SELECT conversation.id, conversation."leadId", conversation."teamId"
FROM public.whatsapp_studio_conversations AS conversation
WHERE conversation."leadId" IS NOT NULL
ON CONFLICT DO NOTHING;

-- Owner sync do lead agora alcança também as conversas vinculadas por esta tabela.
CREATE OR REPLACE FUNCTION public.whatsapp_studio_sync_conversation_owners_from_lead()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  UPDATE public.whatsapp_studio_conversations AS conversation
  SET "sdrProfileId" = NEW."assignedTo",
      "closerProfileId" = NEW."closerId"
  WHERE (
      conversation."leadId" = NEW."id"
      OR conversation."id" IN (
        SELECT link."conversationId"
        FROM public.whatsapp_studio_conversation_leads AS link
        WHERE link."leadId" = NEW."id"
      )
    )
    AND (
      conversation."sdrProfileId" IS DISTINCT FROM NEW."assignedTo"
      OR conversation."closerProfileId" IS DISTINCT FROM NEW."closerId"
    );
  RETURN NEW;
END;
$$;
