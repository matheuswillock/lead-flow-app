-- Cotação no formulário de captação de leads.
-- Gerada por `bun run db:migrate:from-prisma -- lead_form_quote` e reduzida às mudanças desta feature
-- (o diff trazia renomeações de constraint de outras features, vindas do Postgres local atrasado).

do $$
begin
  if not exists (select 1 from pg_type where typname = 'corretor_studio_plan_quote_source') then
    create type "public"."corretor_studio_plan_quote_source" as enum ('simulator', 'public_lead_form');
  end if;
end
$$;

alter table "public"."corretor_studio_plan_quotes"
  add column if not exists "source" public.corretor_studio_plan_quote_source not null default 'simulator'::public.corretor_studio_plan_quote_source;

alter table "public"."corretor_studio_teams"
  add column if not exists "lead_form_quote_enabled" boolean not null default false;
