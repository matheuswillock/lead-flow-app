# Briefing: padronização dos Header Filters (ReUI Filters)

**Status:** aprovado via plano `reui_header_filters_plan.md` em 2026-12-14 (fallback de contexto direto aplicado: binário `impeccable` indisponível no sandbox offline).
**Superfície:** `app` (modo `Operate` — CRM, Calendário, Carteira, Performance, Transferências e Campanhas). Densidade operacional, sem `backdrop-blur`, sem orbs decorativos, tipografia Poppins, tokens semânticos de `DESIGN.md`.
**Alvos principais:**
- `components/reui/filters/*` (primitivo ReUI Filters Radix + `button-group`)
- `app/[supabaseId]/components/header-filters/*` (shell `HeaderFiltersBar`, renderizadores semânticos e adaptadores)
- `app/[supabaseId]/crm/features/container/CrmFiltersBar.tsx`
- `app/[supabaseId]/calendar/features/container/CalendarContainer.tsx`
- `app/[supabaseId]/carteira/features/container/CarteiraFiltersBar.tsx`
- `app/[supabaseId]/performance/features/container/Components/PerfFiltersBar.tsx` e `app/[supabaseId]/performance/reunioes-realizadas/features/container/components/MeetingsHeldFiltersBar.tsx`
- `app/[supabaseId]/lead-transfers/features/container/LeadTransfersFiltersBar.tsx`
- `app/[supabaseId]/email/campanhas/features/container/CampanhasContainer.tsx` e `CampaignLogsTab.tsx`

---

## 1. Propósito e usuário

- **Quem usa:** corretores (SDRs e closers) e managers/masters operando o funil sob pressão de conversão em horário comercial, tanto em desktop (1440 px) quanto em celular (360–375 px).
- **Problema atual:** cada módulo compõe manualmente até 10 triggers pontilhados simultâneos (`LeadsMultiFilter`, `LeadsSingleFilter`, `LeadsStatusFilter`, `LeadsDateFilter`, `LeadsCustomFieldFilter`) ou usa duas linhas distintas no Calendário sem botão `Limpar`. Isso gera ruído visual e inconsistência entre páginas.
- **Resultado esperado:** barra única compartilhada no cabeçalho unindo busca rápida instantânea + ReUI `Filters` (`+ Filtro` e chips removíveis apenas dos filtros ativos) + controles auxiliares específicos da tela (`1d..3m` em Performance, `Ordenar` em CRM, `Presets` onde aplicável e `Limpar`).

---

## 2. Conteúdo, dados e faixas

- **Busca rápida (`Input`):** sempre visível à esquerda nas telas com busca textual (`CRM`, `Calendário`, `Carteira`, `Transferências`, `Campanhas`), preservando `placeholder="Filtrar por nome..."` no CRM.
- **Chips ativos (ReUI `Filters` `variant="basic"`):**
  - `multiselect` com badges coloridos (`c-filters-3`): estágios do CRM (`--stage-*`), status de Carteira/Transferências/Campanhas/Calendário (`--semantic-*`).
  - `multiselect` / `select` de pessoas (`c-filters-4`): SDRs, Closers e "Transferido por" com `Avatar` + `AvatarFallback` de iniciais.
  - `date` range (`c-filters-5`): intervalo de datas com `react-day-picker` + `ptBR` e respeito ao timezone (`useTimezone()`).
  - `boolean` (`c-filters-8`): sinalizadores operacionais do CRM (`Reuniões realizadas`, `Somente rascunhos`, `Precisa remarcar`) e `MultiSkill` em Transferências.
  - Campos agrupados (`c-filters-1`/`c-filters-2`): Campos Personalizados do CRM (até 3 regras simultâneas, operadores `eq`, `neq`, `contains`, `is_empty`, `not_empty`).
- **Faixas realistas:** 0 chips ativos (estado limpo padrão) até ~6–8 chips simultâneos com quebra de linha fluida (`flex-wrap gap-2`) e truncamento seguro em valores longos.

---

## 3. Estados obrigatórios

| Estado | Comportamento |
|---|---|
| Sem filtros ativos | Exibe busca rápida (quando aplicável), botão `+ Filtro`, controles contextuais (ex.: `1d..3m`, `Presets`) e nenhuma área vazia sobrando |
| Adicionando filtro | Popover/cascader abre com busca de campos em PT-BR, agrupamentos claros e teclado acessível (`Arrow`, `Enter`, `Escape`) |
| Chips ativos | Cada filtro ativo aparece como chip editável (campo · operador · valor) com botão `X` individual |
| Limite atingido (Custom Fields CRM) | Ao atingir 3 regras de campo personalizado, desabilita adição de novo campo personalizado com mensagem clara |
| Vazio / sem resultados | Opções sem correspondência no picker exibem `"Nenhum resultado encontrado."` em PT-BR; a lista/tabela abaixo mantém seu estado vazio existente |
| Carregando opções assíncronas/vazias | Campos sem opções (ex.: time sem closers) são omitidos dinamicamente ou exibem estado vazio limpo |
| Erro | Sem alterações silenciosas: erros de fetch continuam tratados pelos Contexts e toasts `sonner` existentes |
| Mobile (360–375 px) | Alvos interativos com altura mínima `min-h-11` (`44px`) abaixo de `lg`, quebra em linhas sem scroll horizontal (`scrollWidth <= innerWidth + 1`) |

---

## 4. Direção visual e restrições (`DESIGN.md` + `corretor-studio-design`)

- **Superfície:** `app` — fundo plano (`--card` / `--popover` / `--secondary`), **zero blur**, **zero orbs**, **zero hex hardcoded**, **zero prefixo `dark:` manual**.
- **Tipografia:** `Poppins`, pesos 400/500/600, `tabular-nums` em contadores.
- **Raios e espaçamento:** chips e inputs em `rounded-md`/`rounded-lg`; layout com `gap-2`; dimensões quadradas com `size-*`.
- **Copy:** exclusivamente PT-BR, sentence case, `você`, sem emojis, separador `·` quando aplicável.
- **Compatibilidade:** `TeamFilterPreset.queryJson` e `localStorage` (`crm:filters:...`) mantêm exatamente seus schemas atuais via adaptadores bidirecionais puros.

---

## 5. Fora de escopo

- Alteração de contratos de API ou schema Prisma nesta entrega.
- Refatoração das barras internas de `/board` e `/pipeline` legados que já redirecionam para `/crm` (apenas mantemos compatibilidade caso montados).
- Backoffice (`app/backoffice/*`).

---

## 6. Validação pós-implementação

- Testes unitários dos adaptadores (`bun test`) + checagens (`typecheck`, `lint`, `governance:check`, `design:check`, `lint:pt-br:strict`, `build`).
- Auditoria `impeccable` (ou revisão equivalente ponto a ponto conforme `craft-floor.md` e `design-system-guard` caso o binário siga indisponível) + inspeção renderizada em 375 px e 1440 px e E2E com `runResponsiveChecks`.
