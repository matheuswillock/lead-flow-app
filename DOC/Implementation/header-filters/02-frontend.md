# 02 - Frontend e Gate Visual: Padronização dos Header Filters (ReUI Filters)

- **Briefing de design:** [`design/header-filters.md`](./design/header-filters.md)
- **Plano aprovado:** `reui_header_filters_plan.md`

---

## Inventário implementado

1. **Primitivos ReUI + shadcn:**
   - `components.json` configurado com registro `@reui`
   - `components/reui/filters/*` e `components/reui/cascader/*` instalados e adaptados para `@/lib/utils`, `bg-card` e alvos touch mobile (`max-lg:h-11`, `max-lg:min-h-11`, `max-lg:size-11`)
   - `components/ui/button-group.tsx`, `components/ui/button.tsx` (`icon-sm`) e `components/ui/dropdown-menu.tsx` (`variant`)

2. **Camada compartilhada (`app/[supabaseId]/components/header-filters/`):**
   - `HeaderFiltersBar.tsx`: shell único compondo busca rápida (`Input` visível à esquerda com `limpar`), ReUI `<Filters variant="basic" size="sm" />`, slots (`leadingSlot`, `trailingSlot`, `actions`) e botão unificado `Limpar`
   - `filterPtBrLocale.ts`: catálogo completo de rótulos e operadores em PT-BR (inclusive tradução para boolean `Sim` / `Não` e separador ` · `)
   - `DateRangeFilterEditor.tsx` & `SingleDateFilterEditor.tsx`: editores com `Calendar` (`ptBR`), atalhos rápidos (`Hoje`, `7 dias`, `30 dias`, `Este mês`) e respeito a `useTimezone()`
   - `filterOptionRenderers.tsx`: renderizadores de badges semânticos (`--stage-*`, `--semantic-*`) e membros (`Avatar` + `AvatarFallback`)
   - `CrmSortControl.tsx` & `useSyncedFilterQuery.ts`
   - `adapters/*.ts` e `adapters/filterAdapters.test.ts`

3. **Páginas migradas (6 telas + subvisões):**
   - **CRM:** `CrmFiltersBar.tsx` (incluindo campos personalizados sob grupo dedicado, `CrmSortControl` e `LeadsFilterPresetsSheet`)
   - **Calendário:** `CalendarContainer.tsx` (`sourceFilter`, `assignedUsers`, `statusFilter`, botão `Agendar Reunião`)
   - **Carteira:** `CarteiraFiltersBar.tsx` (status, origem, SDR, Closer, operadora, vigência, vencimento, busca unificada nome/CPF-CNPJ + `LeadsFilterPresetsSheet`)
   - **Performance + Reuniões realizadas:** `PerfFiltersBar.tsx` (`1d..3m`, SDR, Closer, período + `LeadsFilterPresetsSheet`) e `MeetingsHeldFiltersBar.tsx`
   - **Transferências:** `LeadTransfersFiltersBar.tsx` (`MultiSkill` condicionado a permissão, origem, destino, transferido por, SDR, Closer, período de criação/transferência)
   - **Campanhas + Logs:** `CampanhasContainer.tsx` e `CampaignLogsTab.tsx`

---

## Auditoria `screen-design-gate` (`impeccable` + revisão de critérios)

O binário `impeccable` (`0.1.15`) foi instalado no cache do usuário e copiado para `/home/matheuswillock/.local/bin/impeccable` (visível no `PATH` da sandbox), permitindo executar `.agents/skills/impeccable/scripts/impeccable context` e `impeccable detect` (37 arquivos `.ts`/`.tsx` sem apontamentos estáticos), complementados pela revisão dos 6 critérios contra `.agents/skills/impeccable/reference/craft-floor.md` e `DESIGN.md`:

| Critério | Verificação e ajustes aplicados |
|---|---|
| `harden` | Controle de duplicação via `onBeforeQueryChange` (`allowDuplicate: false`) e filtro nos menus `Duplicate`/`Negate`; preservação de schemas em `TeamFilterPreset.queryJson` e `localStorage` via adaptadores puros; validação do limite `MAX_CUSTOM_FIELD_FILTERS = 3` com estado desabilitado |
| `clarify` | Localização 100% PT-BR em `HEADER_FILTER_LABELS`, `HEADER_FILTER_OPERATOR_LABELS`, `Cascader` (via propagação de `labels`) e opções boolean (`Sim`/`Não`); `CampaignLogStatus` não utilizado removido; placeholder `"Filtrar por nome..."` preservado; campos de operador único em `filters.tsx` agora avançam direto para escolha de valor; larguras dos inputs de `LeadTransfersFiltersBar` (`sm:w-80`) e `CampaignLogsTab` (`sm:w-72`) ajustadas após captura para não truncar o placeholder |
| `adapt` | Adicionadas classes `max-lg:h-11`, `max-lg:min-h-11`, `max-lg:min-w-11` e `max-lg:size-11` em `HeaderFiltersBar`, `CrmSortControl`, `DateRangeFilterEditor`, `SingleDateFilterEditor`, `filters.tsx`, `filters-chip.tsx`, `filters-builder.tsx` e `filters-editors.tsx` para atingir alvos mínimos de `44×44px` abaixo de `lg` e quebra fluida com `flex-wrap gap-2` |
| `typeset` | Escala tipográfica alinhada (`text-xs` em chips, `text-sm` em triggers/busca) usando a fonte do tema (`Poppins`), `truncate` seguro em valores longos e `lucide-react` uniforme |
| `colorize` | Superfície `app` mantida plana com `--card`, `--popover`, `--muted`, `--stage-*` e `--semantic-*`; substituído `bg-background dark:bg-input/30` por `bg-card` em `filters-chip.tsx`; zero `backdrop-blur` e zero hex hardcoded |
| `polish` | Alinhamento vertical uniforme (`h-8` desktop / `h-11` mobile) entre busca rápida, botão `+ Filtro`, chips, controles auxiliares e botão `Limpar` |

---

## Verificações executadas e limitações do ambiente

| Verificação | Resultado observado |
|---|---|
| `.agents/skills/impeccable/scripts/impeccable engine-probe` / `context` / `detect` | Executados na sandbox (`impeccable-engine 0.1.15`), exit 0 (`37` arquivos escaneados, sem achados no escopo regex) |
| `bun test app/[supabaseId]/components/header-filters/adapters/filterAdapters.test.ts` | `6 pass, 0 fail` (30 assertions); executado novamente após os ajustes finais |
| `bun run typecheck` | Exit 0 (após todas as edições) |
| `bun run lint` | Exit 0 (`0 errors, 326 warnings` pré-existentes, após todas as edições) |
| `bun run governance:check`, `governance:check-responsive`, `lint:pt-br:strict`, `design:check` | Todos exit 0 após os ajustes finais |
| Inspeção visual renderizada em container Podman (`next start` + Playwright) | Screenshots capturados e inspecionados para CRM (`1440×900`, popover aberto e `375×812`), Calendário, Carteira, Performance, Reuniões realizadas, Transferências e Campanhas |
| `bun run test` / `bun run test:ui` (rodada prévia ao último ajuste em `filters.tsx` e larguras de busca) | `6841 pass, 1 fail` (`ssrfUrlGuard.test.ts` por ausência de DNS na sandbox) e `test:ui` `127 pass, 0 fail` |

**Escopo não executado integralmente:**
- A suíte E2E completa (`bun run test:compose:e2e`, incluindo `crm.spec.ts`, `calendar.spec.ts`, `carteira.spec.ts`, `email-campanhas.spec.ts` e `runResponsiveChecks`) e o `impeccable detect http://localhost:PORT` contra servidor ao vivo não foram rodados como corrida completa pós-edição final.
