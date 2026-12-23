-- Exclusão definitiva também limpa os dados da pessoa nos registros que sobrevivem ao lead:
-- formulários, conversas do WhatsApp, cotações, propostas e registros técnicos.
-- Lead do backoffice com adesão não pode ser apagado (FK restrict): é anonimizado, e a adesão fica.
-- Um lead anonimizado fica com "deletedAt" preenchido e "purgeAfter" nulo.

-- "purgeAfter" nulo identifica o lead anonimizado, então toda exclusão precisa de prazo. O trigger de
-- UPDATE já cobre quem é excluído depois; este cobre a linha inserida já excluída.
CREATE OR REPLACE FUNCTION public.lead_deletion_deadline_before_insert()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF NEW."deletedAt" IS NOT NULL AND NEW."purgeAfter" IS NULL THEN
    NEW."purgeAfter" := NEW."deletedAt" + interval '30 days';
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE TRIGGER corretor_studio_leads_deletion_deadline_insert
  BEFORE INSERT ON public.corretor_studio_leads
  FOR EACH ROW EXECUTE FUNCTION public.lead_deletion_deadline_before_insert();

CREATE OR REPLACE TRIGGER backoffice_leads_deletion_deadline_insert
  BEFORE INSERT ON public.backoffice_leads
  FOR EACH ROW EXECUTE FUNCTION public.lead_deletion_deadline_before_insert();

-- Mesmo telefone, com ou sem DDI e máscara. Regra de findUniqueLeadMatchByPhone (WhatsAppStudioRepository).
CREATE OR REPLACE FUNCTION public.lead_phone_matches_contact(p_lead_phone text, p_contact_phone text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT coalesce(
           length(d.digits) >= 10 AND length(p_contact_phone) >= 10
           AND (right(p_contact_phone, length(d.digits)) = d.digits
                OR right(d.digits, length(p_contact_phone)) = p_contact_phone),
           false)
    FROM (SELECT regexp_replace(p_lead_phone, '\D', '', 'g') AS digits) d;
$$;

-- Conversas que são só deste lead: vinculadas a ele, ou sem vínculo e com o telefone dele. Ficam de fora
-- as de outro lead do time (por vínculo ou telefone), mesmo na lixeira, porque ele ainda pode voltar;
-- elas são limpas quando o último desses leads sair.
CREATE OR REPLACE FUNCTION public.lead_exclusive_conversation_ids(p_lead_id uuid)
RETURNS SETOF uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT c.id
    FROM public.corretor_studio_leads purged
    JOIN public.whatsapp_studio_conversations c ON c."teamId" = purged."teamId"
   WHERE purged.id = p_lead_id
     AND (c."leadId" = p_lead_id
          OR EXISTS (SELECT 1 FROM public.whatsapp_studio_conversation_leads link
                      WHERE link."conversationId" = c.id AND link."leadId" = p_lead_id)
          OR public.lead_phone_matches_contact(purged.phone, c."contactPhone"))
     AND (c."leadId" IS NULL OR c."leadId" = p_lead_id)
     AND NOT EXISTS (
           SELECT 1 FROM public.whatsapp_studio_conversation_leads other
            WHERE other."conversationId" = c.id AND other."leadId" <> p_lead_id)
     AND NOT EXISTS (
           SELECT 1 FROM public.corretor_studio_leads other
            WHERE other."teamId" = c."teamId"
              AND other.id <> p_lead_id
              AND public.lead_phone_matches_contact(other.phone, c."contactPhone"));
$$;

-- Lead de time: chamada antes do DELETE, enquanto os vínculos ainda existem.
CREATE OR REPLACE FUNCTION public.anonymize_studio_lead_leftovers(p_lead_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_conversations uuid[] := ARRAY(SELECT public.lead_exclusive_conversation_ids(p_lead_id));
BEGIN
  -- Formulários: ficam a pergunta, a pontuação e a campanha, para as estatísticas.
  UPDATE public.corretor_studio_public_form_answers a
     SET value = 'null'::jsonb
    FROM public.corretor_studio_public_form_submissions s
   WHERE s.id = a."submissionId" AND s."leadId" = p_lead_id;

  UPDATE public.corretor_studio_public_form_metric_events e
     SET origin = e.origin - 'recipientEmail' - 'recipientName'
    FROM public.corretor_studio_public_form_submissions s
   WHERE s."leadId" = p_lead_id
     AND e."publicationId" = s."publicationId"
     AND e."visitorSessionId" = s."visitorSessionId"
     AND jsonb_typeof(e.origin) = 'object';

  UPDATE public.corretor_studio_public_form_submissions s
     SET origin = CASE WHEN jsonb_typeof(s.origin) = 'object'
                       THEN s.origin - 'recipientEmail' - 'recipientName' ELSE s.origin END,
         "errorMessage" = NULL,
         "lastDispatchError" = NULL
   WHERE s."leadId" = p_lead_id;

  -- WhatsApp: o telefone é único por time, por isso recebe um marcador com o id da conversa.
  UPDATE public.whatsapp_studio_messages m
     SET content = NULL, "mediaUrl" = NULL, "mediaFileName" = NULL
   WHERE m."conversationId" = ANY (v_conversations);

  UPDATE public.whatsapp_studio_conversations c
     SET "contactPhone" = 'anonimizado:' || c.id::text,
         "contactJid" = NULL,
         "contactName" = NULL,
         "contactAvatarUrl" = NULL,
         "lastMessagePreview" = NULL,
         "unreadCount" = 0
   WHERE c.id = ANY (v_conversations);

  -- Cotações: o link público leva o nome e as idades do cliente, por isso é apagado.
  DELETE FROM public.corretor_studio_plan_quote_shares share
   USING public.corretor_studio_plan_quotes q
   WHERE q.id = share."quoteId" AND q."leadId" = p_lead_id;

  UPDATE public.corretor_studio_plan_quotes q
     SET nome = 'Cotação anonimizada'
   WHERE q."leadId" = p_lead_id;

  -- Registros técnicos que guardam o id do lead sem chave estrangeira.
  DELETE FROM public.lead_administrator_interviews i WHERE i.lead_id = p_lead_id;
  DELETE FROM public.lead_follow_up_reminders r WHERE r.lead_id = p_lead_id;

  UPDATE public.corretor_studio_team_automation_run_logs l
     SET payload = NULL, "errorMessage" = NULL
   WHERE l."leadId" = p_lead_id;

  UPDATE public.corretor_studio_team_webhook_inbound_events e
     SET payload = '{}'::jsonb, "lastError" = NULL
   WHERE e."leadId" = p_lead_id;
END;
$$;

-- Lead do backoffice: registros que sobrevivem, com ou sem adesão.
CREATE OR REPLACE FUNCTION public.anonymize_backoffice_lead_leftovers(p_lead_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  UPDATE public.backoffice_webhook_events e
     SET payload = '{}'::jsonb, "errorMessage" = NULL
    FROM public.backoffice_leads b
   WHERE b.id = p_lead_id AND e.id = b."sourceWebhookEventId";

  UPDATE public.backoffice_proposals p
     SET recipients = '{}', title = 'Proposta anonimizada'
   WHERE p."leadId" = p_lead_id;
END;
$$;

-- Lead com adesão: a linha fica, porque a adesão aponta para ela. A adesão é contrato e mantém os
-- próprios dados; e-mail e CPF/CNPJ que ela lia do lead são copiados antes, para a cobrança seguir.
CREATE OR REPLACE FUNCTION public.anonymize_backoffice_lead_with_adhesion(p_lead_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  UPDATE public.backoffice_adhesions a
     SET email = coalesce(a.email, b.email),
         "cpfCnpj" = coalesce(a."cpfCnpj", b."cpfCnpj")
    FROM public.backoffice_leads b
   WHERE b.id = p_lead_id AND a."leadId" = b.id;

  DELETE FROM public.backoffice_leads_schedule s WHERE s."leadId" = p_lead_id;
  DELETE FROM public.backoffice_lead_offers o WHERE o."leadId" = p_lead_id;
  UPDATE public.backoffice_email_contacts c SET "backofficeLeadId" = NULL WHERE c."backofficeLeadId" = p_lead_id;
  UPDATE public.backoffice_proposals p SET "leadId" = NULL WHERE p."leadId" = p_lead_id;

  -- "qualification_lead_organization" fica: dá nome ao time criado pela adesão.
  UPDATE public.backoffice_leads b
     SET name = 'Lead anonimizado',
         email = NULL,
         phone = NULL,
         "phoneCountry" = NULL,
         "phoneE164" = NULL,
         "cpfCnpj" = NULL,
         notes = NULL,
         "sourceExternalId" = NULL,
         "sourceWebhookEventId" = NULL,
         "meetingTitle" = NULL,
         "meetingNotes" = NULL,
         "meetingLink" = NULL,
         "meetingExtraGuests" = '{}',
         qualification_avg_users = NULL,
         qualification_profile_fit = NULL,
         "purgeAfter" = NULL
   WHERE b.id = p_lead_id;
END;
$$;

-- Purga definitiva: mesma função de antes, agora com a limpeza acima na mesma transação.
CREATE OR REPLACE FUNCTION public.purge_deleted_lead(
  p_table text,
  p_lead_id uuid,
  p_actor uuid,
  p_reason text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_deleted_at timestamptz;
  v_purge_after timestamptz;
  v_team_id uuid;
  v_lead_code text;
  v_actor uuid;
  v_actor_name text;
  v_mode text := 'deleted';
BEGIN
  IF p_table NOT IN ('corretor_studio_leads', 'backoffice_leads') THEN
    RAISE EXCEPTION 'tabela inválida para purga: %', p_table USING ERRCODE = '22023';
  END IF;
  IF p_reason NOT IN ('expired', 'manual') THEN
    RAISE EXCEPTION 'motivo inválido para purga: %', p_reason USING ERRCODE = '22023';
  END IF;

  -- Trava a linha: purga e restauração não correm ao mesmo tempo.
  IF p_table = 'corretor_studio_leads' THEN
    SELECT l."deletedAt", l."purgeAfter", l."teamId", l."leadCode"
      INTO v_deleted_at, v_purge_after, v_team_id, v_lead_code
      FROM public.corretor_studio_leads l
     WHERE l.id = p_lead_id
       FOR UPDATE;
  ELSE
    SELECT b."deletedAt", b."purgeAfter"
      INTO v_deleted_at, v_purge_after
      FROM public.backoffice_leads b
     WHERE b.id = p_lead_id
       FOR UPDATE;
  END IF;

  IF NOT FOUND OR v_deleted_at IS NULL THEN
    RETURN false;
  END IF;

  -- Expirada: só depois do prazo. Manual: só com autor.
  IF p_reason = 'expired' AND (v_purge_after IS NULL OR v_purge_after > now()) THEN
    RETURN false;
  END IF;
  IF p_reason = 'manual' AND p_actor IS NULL THEN
    RETURN false;
  END IF;

  -- Sem prazo, o lead do backoffice já foi anonimizado: não há mais o que limpar.
  IF p_table = 'backoffice_leads' AND v_purge_after IS NULL THEN
    RETURN false;
  END IF;

  -- Autor só entra na trilha se o perfil existir.
  SELECT p.id, p."fullName" INTO v_actor, v_actor_name
    FROM public.corretor_studio_profiles p
   WHERE p.id = p_actor;

  -- Libera o guard de hard delete e o trigger de auditoria só para este id, nesta transação.
  PERFORM set_config('app.purging_lead_id', p_lead_id::text, true);

  -- Limpeza da trilha do lead: zera before/after e mantém só chaves permitidas.
  -- "reason" é texto livre: fica só nas linhas PURGE e SOFT_DELETE.
  UPDATE public.corretor_studio_audit_logs a
     SET before = NULL,
         after = NULL,
         metadata = (
           SELECT coalesce(jsonb_object_agg(m.key, m.value), '{}'::jsonb)
             FROM jsonb_each(coalesce(a.metadata, '{}'::jsonb)) m
            WHERE m.key IN ('table', 'operation', 'event', 'teamId', 'leadCode', 'source', 'actorSource',
                            'actorName', 'requestId', 'reason', 'mergedIntoLeadId', 'tool', 'outcome',
                            'grantId', 'clientId', 'confirmedLeadCode')
              AND (m.key <> 'reason' OR (a.metadata->>'event') IN ('PURGE', 'SOFT_DELETE'))
         )
   WHERE a."entityType" = 'LEAD'
     AND a."entityId" = p_lead_id;

  -- Notificações que citam o lead saem junto com ele.
  DELETE FROM public.corretor_studio_notifications n
   WHERE n.metadata->>'leadId' = p_lead_id::text;

  IF p_table = 'corretor_studio_leads' THEN
    PERFORM public.anonymize_studio_lead_leftovers(p_lead_id);
    DELETE FROM public.corretor_studio_leads WHERE id = p_lead_id;
  ELSE
    PERFORM public.anonymize_backoffice_lead_leftovers(p_lead_id);
    IF EXISTS (SELECT 1 FROM public.backoffice_adhesions a WHERE a."leadId" = p_lead_id) THEN
      v_mode := 'anonymized';
      PERFORM public.anonymize_backoffice_lead_with_adhesion(p_lead_id);
    ELSE
      DELETE FROM public.backoffice_leads WHERE id = p_lead_id;
    END IF;
  END IF;

  -- Uma única linha PURGE, sem dados pessoais.
  INSERT INTO public.corretor_studio_audit_logs
    (id, "entityType", "entityId", action, "actorProfileId", before, after, metadata)
  VALUES (
    gen_random_uuid(),
    'LEAD'::public."AuditEntityType",
    p_lead_id,
    'DELETE'::public."AuditAction",
    v_actor,
    NULL,
    NULL,
    jsonb_build_object(
      'table', p_table,
      'operation', 'DELETE',
      'event', 'PURGE',
      'mode', v_mode,
      'teamId', v_team_id,
      'leadCode', v_lead_code,
      'source', coalesce(nullif(current_setting('app.audit_source', true), ''),
                         CASE WHEN p_reason = 'expired' THEN 'cron' ELSE 'app' END),
      'actorSource', CASE WHEN v_actor IS NULL THEN 'unknown' ELSE 'context' END,
      'actorName', v_actor_name,
      'requestId', nullif(current_setting('app.request_id', true), ''),
      'reason', p_reason
    )
  );

  PERFORM set_config('app.purging_lead_id', '', true);
  RETURN true;
END;
$$;

-- Só o servidor (service_role / owner) chama estas funções. Anon e authenticated não.
REVOKE EXECUTE ON FUNCTION public.purge_deleted_lead(text, uuid, uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.lead_phone_matches_contact(text, text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.lead_exclusive_conversation_ids(uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.anonymize_studio_lead_leftovers(uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.anonymize_backoffice_lead_leftovers(uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.anonymize_backoffice_lead_with_adhesion(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.purge_deleted_lead(text, uuid, uuid, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.lead_exclusive_conversation_ids(uuid) TO service_role;
