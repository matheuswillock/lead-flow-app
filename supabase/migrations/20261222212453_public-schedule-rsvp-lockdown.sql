-- RSVP e fila de eventos do agendamento público: acesso só pelo servidor (Prisma).
-- anon e authenticated não leem nem escrevem direto. Sem policy e sem grant, o PostgREST não expõe nada.

-- 1. Apaga qualquer policy de anon/authenticated/PUBLIC e liga RLS.
DO $$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT p.tablename, p.policyname
      FROM pg_policies p
     WHERE p.schemaname = 'public'
       AND p.tablename = ANY (ARRAY[
         'corretor_studio_public_schedule_rsvp_links',
         'corretor_studio_public_schedule_event_outbox'
       ]::text[])
       AND p.roles && ARRAY['anon', 'authenticated', 'public']::name[]
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', r.policyname, r.tablename);
  END LOOP;
END;
$$;

ALTER TABLE public.corretor_studio_public_schedule_rsvp_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.corretor_studio_public_schedule_event_outbox ENABLE ROW LEVEL SECURITY;

-- 2. Remove todos os privilégios diretos de anon e authenticated.
REVOKE ALL ON TABLE
  public.corretor_studio_public_schedule_rsvp_links,
  public.corretor_studio_public_schedule_event_outbox
FROM anon, authenticated;
