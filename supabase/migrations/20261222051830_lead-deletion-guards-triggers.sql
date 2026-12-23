-- Exclusão de leads: índice parcial da lixeira, backfill de prazo, prazo de 30 dias e bloqueio de hard delete.
-- O Prisma não expressa índice parcial, por isso o índice fica aqui.

-- Lista da lixeira por time: só linhas excluídas.
CREATE INDEX IF NOT EXISTS corretor_studio_leads_team_deleted_partial_idx
  ON public.corretor_studio_leads ("teamId", "deletedAt")
  WHERE "deletedAt" IS NOT NULL;

-- Backfill: leads já na lixeira ganham 30 dias a partir de agora (não a partir da data antiga da exclusão),
-- para ninguém ser purgado logo após esta migration. Idempotente: só toca linhas sem prazo.
UPDATE public.corretor_studio_leads
   SET "purgeAfter" = now() + interval '30 days'
 WHERE "deletedAt" IS NOT NULL
   AND "purgeAfter" IS NULL;

-- Prazo: exclusão sem prazo ganha deletedAt + 30 dias; restaurar zera prazo e autor da exclusão.
-- Vale para as duas tabelas de leads, que têm as mesmas colunas.
CREATE OR REPLACE FUNCTION public.lead_deletion_deadline_before_update()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF OLD."deletedAt" IS NULL AND NEW."deletedAt" IS NOT NULL THEN
    IF NEW."purgeAfter" IS NULL THEN
      NEW."purgeAfter" := NEW."deletedAt" + interval '30 days';
    END IF;
  END IF;

  IF OLD."deletedAt" IS NOT NULL AND NEW."deletedAt" IS NULL THEN
    NEW."purgeAfter" := NULL;
    NEW."deletedByProfileId" := NULL;
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE TRIGGER corretor_studio_leads_deletion_deadline
  BEFORE UPDATE ON public.corretor_studio_leads
  FOR EACH ROW EXECUTE FUNCTION public.lead_deletion_deadline_before_update();

CREATE OR REPLACE TRIGGER backoffice_leads_deletion_deadline
  BEFORE UPDATE ON public.backoffice_leads
  FOR EACH ROW EXECUTE FUNCTION public.lead_deletion_deadline_before_update();

-- Guard de hard delete: apagar lead só com app.allow_lead_hard_delete='on' ou durante a purga oficial
-- daquele mesmo id (app.purging_lead_id). Cobre DELETE direto e cascata (time, perfil master).
CREATE OR REPLACE FUNCTION public.lead_block_hard_delete()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF coalesce(current_setting('app.allow_lead_hard_delete', true), '') = 'on' THEN
    RETURN OLD;
  END IF;

  IF coalesce(current_setting('app.purging_lead_id', true), '') = OLD.id::text THEN
    RETURN OLD;
  END IF;

  RAISE EXCEPTION 'LEAD_HARD_DELETE_BLOCKED: lead não pode ser apagado definitivamente fora da purga oficial'
    USING ERRCODE = 'P0001';
END;
$$;

CREATE OR REPLACE TRIGGER corretor_studio_leads_block_hard_delete
  BEFORE DELETE ON public.corretor_studio_leads
  FOR EACH ROW EXECUTE FUNCTION public.lead_block_hard_delete();

CREATE OR REPLACE TRIGGER backoffice_leads_block_hard_delete
  BEFORE DELETE ON public.backoffice_leads
  FOR EACH ROW EXECUTE FUNCTION public.lead_block_hard_delete();
