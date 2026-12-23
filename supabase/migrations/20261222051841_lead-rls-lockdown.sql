-- RLS e grants da exclusão de leads.
-- Acesso de leads é feito pelo servidor (Prisma). anon e authenticated não leem nem escrevem essas tabelas
-- direto. Atividades e reações ficam só para leitura de membros do time (realtime depende disso).

-- Visibilidade: membro do time do lead, lead não excluído. SECURITY DEFINER porque a policy roda como
-- authenticated, que não tem mais SELECT nas tabelas de lead.
CREATE OR REPLACE FUNCTION public.lead_visible_to_current_user(p_lead_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
      FROM public.corretor_studio_leads l
      JOIN public.corretor_studio_team_members tm ON tm."teamId" = l."teamId"
      JOIN public.corretor_studio_profiles p ON p.id = tm."profileId"
     WHERE l.id = p_lead_id
       AND l."deletedAt" IS NULL
       AND (p."supabaseId" = auth.uid() OR p.id = auth.uid())
  );
$$;

-- Reações: resolve o lead pela atividade, pelo mesmo critério.
CREATE OR REPLACE FUNCTION public.lead_activity_visible_to_current_user(p_activity_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT public.lead_visible_to_current_user(
    (SELECT a."leadId" FROM public.corretor_studio_lead_activities a WHERE a.id = p_activity_id)
  );
$$;

REVOKE EXECUTE ON FUNCTION public.lead_visible_to_current_user(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.lead_activity_visible_to_current_user(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lead_visible_to_current_user(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.lead_activity_visible_to_current_user(uuid) TO authenticated;

-- 1. Tabelas de lead: apaga toda policy de anon/authenticated/PUBLIC e liga RLS.
--    Sem policy e sem grant, anon e authenticated não veem nem alteram nada.
DO $$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT p.tablename, p.policyname
      FROM pg_policies p
     WHERE p.schemaname = 'public'
       AND p.tablename = ANY (ARRAY[
         'corretor_studio_leads', 'backoffice_leads', 'corretor_studio_leads_schedule',
         'corretor_studio_lead_finalized', 'corretor_studio_lead_portfolio', 'corretor_studio_lead_transfers',
         'corretor_studio_lead_tags', 'corretor_studio_lead_tag_assignments', 'corretor_studio_lead_attachments',
         'corretor_studio_lead_custom_field_values', 'corretor_studio_lead_document_requests',
         'corretor_studio_lead_document_request_items', 'corretor_studio_tasks', 'corretor_studio_audit_logs',
         'corretor_studio_lead_finalized_holders', 'corretor_studio_lead_finalized_dependents',
         'corretor_studio_lead_proposal_reviews', 'corretor_studio_lead_required_documents',
         'corretor_studio_task_assignees', 'backoffice_leads_schedule', 'backoffice_lead_offers',
         'corretor_studio_lead_activities', 'corretor_studio_lead_activity_reactions'
       ]::text[])
       AND p.roles && ARRAY['anon', 'authenticated', 'public']::name[]
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', r.policyname, r.tablename);
  END LOOP;
END;
$$;

ALTER TABLE public.corretor_studio_leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.backoffice_leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.corretor_studio_leads_schedule ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.corretor_studio_lead_finalized ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.corretor_studio_lead_portfolio ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.corretor_studio_lead_transfers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.corretor_studio_lead_tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.corretor_studio_lead_tag_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.corretor_studio_lead_attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.corretor_studio_lead_custom_field_values ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.corretor_studio_lead_document_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.corretor_studio_lead_document_request_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.corretor_studio_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.corretor_studio_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.corretor_studio_lead_finalized_holders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.corretor_studio_lead_finalized_dependents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.corretor_studio_lead_proposal_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.corretor_studio_lead_required_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.corretor_studio_task_assignees ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.backoffice_leads_schedule ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.backoffice_lead_offers ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE
  public.corretor_studio_leads,
  public.backoffice_leads,
  public.corretor_studio_leads_schedule,
  public.corretor_studio_lead_finalized,
  public.corretor_studio_lead_portfolio,
  public.corretor_studio_lead_transfers,
  public.corretor_studio_lead_tags,
  public.corretor_studio_lead_tag_assignments,
  public.corretor_studio_lead_attachments,
  public.corretor_studio_lead_custom_field_values,
  public.corretor_studio_lead_document_requests,
  public.corretor_studio_lead_document_request_items,
  public.corretor_studio_tasks,
  public.corretor_studio_lead_finalized_holders,
  public.corretor_studio_lead_finalized_dependents,
  public.corretor_studio_lead_proposal_reviews,
  public.corretor_studio_lead_required_documents,
  public.corretor_studio_task_assignees,
  public.backoffice_leads_schedule,
  public.backoffice_lead_offers,
  public.corretor_studio_audit_logs
FROM anon, authenticated;

-- 2. Atividades e reações: só SELECT para authenticated, pela mesma visibilidade de time.
ALTER TABLE public.corretor_studio_lead_activities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.corretor_studio_lead_activity_reactions ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.corretor_studio_lead_activities, public.corretor_studio_lead_activity_reactions
FROM anon, authenticated;
GRANT SELECT ON TABLE public.corretor_studio_lead_activities, public.corretor_studio_lead_activity_reactions
TO authenticated;

DROP POLICY IF EXISTS lead_activities_select ON public.corretor_studio_lead_activities;
CREATE POLICY lead_activities_select ON public.corretor_studio_lead_activities
  FOR SELECT TO authenticated
  USING (public.lead_visible_to_current_user("leadId"));

DROP POLICY IF EXISTS lead_activity_reactions_select ON public.corretor_studio_lead_activity_reactions;
CREATE POLICY lead_activity_reactions_select ON public.corretor_studio_lead_activity_reactions
  FOR SELECT TO authenticated
  USING (public.lead_activity_visible_to_current_user("activityId"));

-- 3. Tabelas novas da exclusão: RLS ligado, sem policy e sem grant para anon/authenticated.
ALTER TABLE public.corretor_studio_lead_deletion_guards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.corretor_studio_lead_deletion_bursts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.corretor_studio_lead_deletion_alert_deliveries ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE
  public.corretor_studio_lead_deletion_guards,
  public.corretor_studio_lead_deletion_bursts,
  public.corretor_studio_lead_deletion_alert_deliveries
FROM anon, authenticated;
