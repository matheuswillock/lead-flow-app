-- Trilha de auditoria de leads por trigger (corretor_studio_audit_logs, entityType LEAD).
-- Autor, origem e metadados vêm do contexto da transação (GUCs app.*), definidos pelo app.

-- Imutabilidade: a trilha não muda nem some. Duas exceções:
--  1. actorProfileId vai para null (FK ao apagar o perfil), quando nenhuma outra coluna muda;
--  2. limpeza da purga: só before/after/metadata de linhas do lead que está sendo purgado.
CREATE OR REPLACE FUNCTION public.corretor_studio_audit_logs_immutable()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF OLD."actorProfileId" IS NOT NULL AND NEW."actorProfileId" IS NULL
       AND (NEW.id, NEW."entityType", NEW."entityId", NEW.action, NEW.before, NEW.after, NEW.metadata, NEW."createdAt")
           IS NOT DISTINCT FROM
           (OLD.id, OLD."entityType", OLD."entityId", OLD.action, OLD.before, OLD.after, OLD.metadata, OLD."createdAt")
    THEN
      RETURN NEW;
    END IF;

    IF OLD."entityType"::text = 'LEAD'
       AND coalesce(current_setting('app.purging_lead_id', true), '') = OLD."entityId"::text
       AND (NEW.id, NEW."entityType", NEW."entityId", NEW.action, NEW."actorProfileId", NEW."createdAt")
           IS NOT DISTINCT FROM
           (OLD.id, OLD."entityType", OLD."entityId", OLD.action, OLD."actorProfileId", OLD."createdAt")
    THEN
      RETURN NEW;
    END IF;
  END IF;

  RAISE EXCEPTION 'AUDIT_LOG_IMMUTABLE: a trilha de auditoria não pode ser alterada nem apagada'
    USING ERRCODE = 'P0001';
END;
$$;

CREATE OR REPLACE TRIGGER corretor_studio_audit_logs_immutable
  BEFORE UPDATE OR DELETE ON public.corretor_studio_audit_logs
  FOR EACH ROW EXECUTE FUNCTION public.corretor_studio_audit_logs_immutable();

-- Função genérica de auditoria de linha.
--   TG_ARGV[0]: coluna que aponta para o lead ("id" nas tabelas de leads, "leadId" nos filhos,
--               "requestId" nos itens de documento, que chegam ao lead pelo pedido).
--   TG_ARGV[1]: colunas excluídas do before/after, separadas por vírgula (tokens, segredos, payloads).
--               "updatedAt" é sempre excluída: sozinha não é mudança.
-- Linhas de um lead em purga (app.purging_lead_id) não são gravadas: a purga grava uma única linha PURGE.
-- SECURITY DEFINER: a trilha grava sempre, qualquer que seja o papel que alterou o lead. Anon e
-- authenticated não têm acesso à auditoria, então a escrita não pode depender do papel de quem altera.
CREATE OR REPLACE FUNCTION public.lead_audit_row_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_old jsonb := CASE WHEN TG_OP IN ('UPDATE', 'DELETE') THEN to_jsonb(OLD) END;
  v_new jsonb := CASE WHEN TG_OP IN ('INSERT', 'UPDATE') THEN to_jsonb(NEW) END;
  v_row jsonb := coalesce(to_jsonb(NEW), to_jsonb(OLD));
  v_excluded text[] := array_remove(array['updatedAt'] || string_to_array(coalesce(TG_ARGV[1], ''), ','), '');
  v_lead uuid;
  v_purging text := nullif(current_setting('app.purging_lead_id', true), '');
  v_is_lead_table boolean := TG_TABLE_NAME IN ('corretor_studio_leads', 'backoffice_leads');
  v_action text;
  v_event text;
  v_before jsonb;
  v_after jsonb;
  v_team_id text;
  v_lead_code text;
  v_actor uuid;
  v_actor_source text;
  v_actor_name text;
  v_ctx_actor text := nullif(current_setting('app.actor_profile_id', true), '');
  v_ctx_event text := nullif(current_setting('app.audit_event', true), '');
  v_meta jsonb;
BEGIN
  -- Lead dono da linha.
  IF TG_ARGV[0] = 'requestId' THEN
    SELECT r."leadId" INTO v_lead
      FROM public.corretor_studio_lead_document_requests r
     WHERE r.id = (v_row->>'requestId')::uuid;
  ELSE
    v_lead := (v_row->>TG_ARGV[0])::uuid;
  END IF;

  IF v_lead IS NULL OR v_purging = v_lead::text THEN
    RETURN NULL;
  END IF;

  -- Diferença: só campos alterados (UPDATE), todos (INSERT/DELETE), sem as colunas excluídas.
  IF TG_OP = 'UPDATE' THEN
    SELECT coalesce(jsonb_object_agg(o.key, o.value), '{}'::jsonb) INTO v_before
      FROM jsonb_each(v_old) o
     WHERE NOT (o.key = ANY (v_excluded))
       AND o.value IS DISTINCT FROM (v_new -> o.key);

    SELECT coalesce(jsonb_object_agg(n.key, n.value), '{}'::jsonb) INTO v_after
      FROM jsonb_each(v_new) n
     WHERE NOT (n.key = ANY (v_excluded))
       AND n.value IS DISTINCT FROM (v_old -> n.key);

    IF v_before = '{}'::jsonb AND v_after = '{}'::jsonb THEN
      RETURN NULL;
    END IF;
  ELSIF TG_OP = 'INSERT' THEN
    SELECT coalesce(jsonb_object_agg(n.key, n.value), '{}'::jsonb) INTO v_after
      FROM jsonb_each(v_new) n
     WHERE NOT (n.key = ANY (v_excluded));
  ELSE
    SELECT coalesce(jsonb_object_agg(o.key, o.value), '{}'::jsonb) INTO v_before
      FROM jsonb_each(v_old) o
     WHERE NOT (o.key = ANY (v_excluded));
  END IF;

  -- Evento: nas tabelas de leads, exclusão e restauração têm nome próprio.
  v_action := CASE TG_OP WHEN 'INSERT' THEN 'CREATE' WHEN 'DELETE' THEN 'DELETE' ELSE 'UPDATE' END;
  v_event := CASE TG_OP WHEN 'INSERT' THEN 'CREATE' WHEN 'DELETE' THEN 'DELETE' ELSE 'UPDATE' END;

  IF TG_OP = 'UPDATE' AND v_is_lead_table THEN
    IF v_old->>'deletedAt' IS NULL AND v_new->>'deletedAt' IS NOT NULL THEN
      v_action := 'DELETE';
      v_event := CASE WHEN v_ctx_event = 'MERGE' THEN 'MERGE' ELSE 'SOFT_DELETE' END;
    ELSIF v_old->>'deletedAt' IS NOT NULL AND v_new->>'deletedAt' IS NULL THEN
      v_action := 'UPDATE';
      v_event := 'RESTORE';
    END IF;
  END IF;

  -- Autor: contexto da transação; senão, o autor gravado na própria linha de exclusão; senão, desconhecido.
  IF v_ctx_actor IS NOT NULL AND EXISTS (
       SELECT 1 FROM public.corretor_studio_profiles p WHERE p.id = v_ctx_actor::uuid) THEN
    v_actor := v_ctx_actor::uuid;
    v_actor_source := 'context';
  ELSIF v_event = 'SOFT_DELETE' AND v_new->>'deletedByProfileId' IS NOT NULL AND EXISTS (
       SELECT 1 FROM public.corretor_studio_profiles p WHERE p.id = (v_new->>'deletedByProfileId')::uuid) THEN
    v_actor := (v_new->>'deletedByProfileId')::uuid;
    v_actor_source := 'row';
  ELSE
    v_actor_source := 'unknown';
  END IF;

  IF v_actor IS NOT NULL THEN
    SELECT p."fullName" INTO v_actor_name FROM public.corretor_studio_profiles p WHERE p.id = v_actor;
  END IF;

  -- Time e código do lead: da própria linha nas tabelas de leads; nos filhos, do lead.
  IF v_is_lead_table THEN
    v_team_id := v_row->>'teamId';
    v_lead_code := v_row->>'leadCode';
  ELSE
    SELECT l."teamId"::text, l."leadCode" INTO v_team_id, v_lead_code
      FROM public.corretor_studio_leads l
     WHERE l.id = v_lead;
  END IF;

  v_meta := jsonb_build_object(
    'table', TG_TABLE_NAME,
    'operation', TG_OP,
    'event', v_event,
    'teamId', v_team_id,
    'leadCode', v_lead_code,
    'source', nullif(current_setting('app.audit_source', true), ''),
    'actorSource', v_actor_source,
    'actorName', v_actor_name,
    'requestId', nullif(current_setting('app.request_id', true), '')
  );

  -- Metadados do app: JSON inválido falha a escrita de propósito (a alteração do lead cai junto).
  IF nullif(current_setting('app.audit_metadata', true), '') IS NOT NULL THEN
    v_meta := v_meta || (current_setting('app.audit_metadata', true))::jsonb;
  END IF;

  INSERT INTO public.corretor_studio_audit_logs
    (id, "entityType", "entityId", action, "actorProfileId", before, after, metadata)
  VALUES
    (gen_random_uuid(), 'LEAD'::public."AuditEntityType", v_lead, v_action::public."AuditAction",
     v_actor, v_before, v_after, v_meta);

  RETURN NULL;
END;
$$;

-- Triggers AFTER nas tabelas da trilha. Atividades: só UPDATE e DELETE (são o registro do contato).
CREATE OR REPLACE TRIGGER corretor_studio_leads_audit
  AFTER INSERT OR UPDATE OR DELETE ON public.corretor_studio_leads
  FOR EACH ROW EXECUTE FUNCTION public.lead_audit_row_change('id');

CREATE OR REPLACE TRIGGER corretor_studio_leads_schedule_audit
  AFTER INSERT OR UPDATE OR DELETE ON public.corretor_studio_leads_schedule
  FOR EACH ROW EXECUTE FUNCTION public.lead_audit_row_change('leadId',
    'publicShareTokenHash,inviteDispatchLastPayload,inviteDispatchLastError');

CREATE OR REPLACE TRIGGER corretor_studio_lead_finalized_audit
  AFTER INSERT OR UPDATE OR DELETE ON public.corretor_studio_lead_finalized
  FOR EACH ROW EXECUTE FUNCTION public.lead_audit_row_change('leadId', 'contractFileUrl');

CREATE OR REPLACE TRIGGER corretor_studio_lead_portfolio_audit
  AFTER INSERT OR UPDATE OR DELETE ON public.corretor_studio_lead_portfolio
  FOR EACH ROW EXECUTE FUNCTION public.lead_audit_row_change('leadId');

CREATE OR REPLACE TRIGGER corretor_studio_lead_transfers_audit
  AFTER INSERT OR UPDATE OR DELETE ON public.corretor_studio_lead_transfers
  FOR EACH ROW EXECUTE FUNCTION public.lead_audit_row_change('leadId');

CREATE OR REPLACE TRIGGER corretor_studio_lead_tag_assignments_audit
  AFTER INSERT OR UPDATE OR DELETE ON public.corretor_studio_lead_tag_assignments
  FOR EACH ROW EXECUTE FUNCTION public.lead_audit_row_change('leadId');

CREATE OR REPLACE TRIGGER corretor_studio_lead_attachments_audit
  AFTER INSERT OR UPDATE OR DELETE ON public.corretor_studio_lead_attachments
  FOR EACH ROW EXECUTE FUNCTION public.lead_audit_row_change('leadId', 'fileUrl');

CREATE OR REPLACE TRIGGER corretor_studio_lead_custom_field_values_audit
  AFTER INSERT OR UPDATE OR DELETE ON public.corretor_studio_lead_custom_field_values
  FOR EACH ROW EXECUTE FUNCTION public.lead_audit_row_change('leadId');

CREATE OR REPLACE TRIGGER corretor_studio_lead_document_requests_audit
  AFTER INSERT OR UPDATE OR DELETE ON public.corretor_studio_lead_document_requests
  FOR EACH ROW EXECUTE FUNCTION public.lead_audit_row_change('leadId', 'publicToken');

CREATE OR REPLACE TRIGGER corretor_studio_lead_document_request_items_audit
  AFTER INSERT OR UPDATE OR DELETE ON public.corretor_studio_lead_document_request_items
  FOR EACH ROW EXECUTE FUNCTION public.lead_audit_row_change('requestId');

CREATE OR REPLACE TRIGGER corretor_studio_tasks_audit
  AFTER INSERT OR UPDATE OR DELETE ON public.corretor_studio_tasks
  FOR EACH ROW EXECUTE FUNCTION public.lead_audit_row_change('leadId');

CREATE OR REPLACE TRIGGER corretor_studio_lead_activities_audit
  AFTER UPDATE OR DELETE ON public.corretor_studio_lead_activities
  FOR EACH ROW EXECUTE FUNCTION public.lead_audit_row_change('leadId');

CREATE OR REPLACE TRIGGER backoffice_leads_audit
  AFTER INSERT OR UPDATE OR DELETE ON public.backoffice_leads
  FOR EACH ROW EXECUTE FUNCTION public.lead_audit_row_change('id');

CREATE OR REPLACE TRIGGER backoffice_leads_schedule_audit
  AFTER INSERT OR UPDATE OR DELETE ON public.backoffice_leads_schedule
  FOR EACH ROW EXECUTE FUNCTION public.lead_audit_row_change('leadId',
    'publicShareTokenHash,inviteDispatchLastPayload,inviteDispatchLastError');
