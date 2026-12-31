-- Purga definitiva de lead na lixeira (expirada pelo cron ou manual de master/gerente).
-- Retorna false quando a purga não deve ocorrer; não apaga nada nesse caso.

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

  -- Lead do backoffice com adesão não é purgado (FK restrict da adesão).
  IF p_table = 'backoffice_leads' AND EXISTS (
       SELECT 1 FROM public.backoffice_adhesions a WHERE a."leadId" = p_lead_id) THEN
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
    DELETE FROM public.corretor_studio_leads WHERE id = p_lead_id;
  ELSE
    DELETE FROM public.backoffice_leads WHERE id = p_lead_id;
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

-- Só o servidor (service_role / owner) chama a purga. Anon e authenticated não.
REVOKE EXECUTE ON FUNCTION public.purge_deleted_lead(text, uuid, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.purge_deleted_lead(text, uuid, uuid, text) TO service_role;
