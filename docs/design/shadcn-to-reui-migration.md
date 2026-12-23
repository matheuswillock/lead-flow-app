# Migração shadcn UI → RE UI

**Status:** normativo. Referenciado por `agents.md` › Context routing e por `.governance/ai/frontend.md`.
**Verificação:** `bun run governance:check-reui-migration` (`scripts/check-reui-migration.ts`).
**Levantamento:** 2026-12-17.

A stack padrão de design passa a ser a [RE UI](https://reui.io). Ela não substitui o shadcn: é um registry compatível que adiciona 27 componentes próprios (`data-grid`, `frame`, `alert`, `badge`, `kanban`, `stepper`, `filters`…) e centenas de exemplos `c-*`, todos montados sobre os primitivos shadcn no style do projeto (`radix-vega`, `components.json`).

Por isso a migração tem duas camadas:

1. **Primitivo** (Button, Dialog, Input, Select…): a RE UI não tem versão própria (o registry `@reui` responde 404 para `button`). O alvo é o primitivo shadcn **radix-vega** instalado em `components/reui/`, com os ajustes do projeto portados (seção "Ajustes que acompanham o primitivo").
2. **Padrão** (tabela com ordenação, card de dados, alerta, paginação, kanban…): quando a RE UI tem componente ou exemplo para o padrão, a tela usa a RE UI, e não uma composição artesanal sobre o primitivo.

## Regra

- **Código novo** importa de `@/components/reui/*` (ou Smooth UI / animate-ui, que continuam). Importar um módulo legado de `@/components/ui/*` em arquivo novo reprova o check.
- **Código legado** está listado, arquivo por arquivo, em `legacyExceptions.uiShadcnLegacyAllowlist` (`.governance/ai-governance.config.json`). A lista é congelada em `.governance/frozen-allowlists.json`: só encolhe.
- **Tocou, migra.** Um arquivo da lista que aparece no diff da branch (contra `origin/develop`) reprova até ser migrado e sair da lista no mesmo PR.
- **Exceção pontual** (hotfix urgente, por exemplo): comentário `reui-migration-ignore: motivo` na linha do import ou na anterior. Exige revisão do owner.
- `components.json` aponta `aliases.ui` para `@/components/reui`: todo `shadcn add` instala ali e nunca sobrescreve o legado. Nenhum arquivo novo entra em `components/ui/`: o check reprova módulo não classificado.

## Paralelo shadcn → RE UI

Consumidores = arquivos que importam `@/components/ui/<módulo>` em `app/`, `components/`, `hooks/` e `lib/` no dia do levantamento.

### Primitivos legados (`reuiMigration.legacyUiModules`)

| Módulo | Consumidores | Alvo | Observação |
|---|---:|---|---|
| `button` | 427 | `components/reui/button` (radix-vega) | Já existe; carrega `btn-primary-accessible` e toque de 44px. Base twin não submete form por padrão; radix twin sim. |
| `skeleton` | 282 | primitivo radix-vega | Em tabela que carrega, o `data-grid` desenha as linhas-esqueleto (`meta.skeleton`). |
| `badge` | 242 | `components/reui/badge` (`@reui/badge`) | Estado usa variante `<tom>-light`; rótulo neutro usa `outline`. Inclui o badge de status de lead (`DESIGN.md`). |
| `input` | 189 | primitivo radix-vega | Telefone → `@reui/phone-input`; número com +/- → `@reui/number-field`; ícone/botão dentro → `input-group`. |
| `dialog` | 127 | primitivo radix-vega | Confirmação destrutiva → `alert-dialog`; formulário longo → `sheet`. Portar `max-lg:`. |
| `select` | 112 | primitivo radix-vega | Lista longa com busca → `combobox`/`@reui/autocomplete`; níveis aninhados → `@reui/cascader`; campo simples nativo → `native-select`. Portar `max-lg:`. |
| `separator` | 103 | primitivo radix-vega | |
| `card` | 98 | `@reui/frame` para superfícies de dados/ferramenta; primitivo radix-vega para card de conteúdo | Uma família de contêiner por tela: nunca Card dentro de Frame nem Frame dentro de Card. |
| `field` | 97 | primitivo radix-vega | `FieldTitle` não nomeia controle: use `FieldLabel`. |
| `label` | 92 | primitivo radix-vega | |
| `table` | 79 | `@reui/data-grid` quando há ordenação, filtro, paginação ou seleção; primitivo radix-vega para lista curta estática | `data-grid` exige TanStack Table **v9** (repo em v8.21.3): a primeira migração faz o upgrade. Paginação: ver "Padrões". |
| `alert` | 75 | `@reui/alert` | Variantes `success`, `info`, `warning`, `destructive`, `invert` (tokens estendidos da RE UI). |
| `alert-dialog` | 71 | `components/reui/alert-dialog` | Já existe (c-alert-dialog-12). |
| `tooltip` | 49 | primitivo radix-vega | Radix exige `TooltipProvider`. Portar o uso de `btn-primary-accessible`. |
| `textarea` | 48 | primitivo radix-vega | |
| `dropdown-menu` | 44 | `components/reui/dropdown-menu` | Já existe (c-dropdown-menu-9/11). |
| `switch` | 37 | primitivo radix-vega | |
| `checkbox` | 33 | primitivo radix-vega | |
| `popover` | 31 | primitivo radix-vega | |
| `tabs` | 31 | primitivo radix-vega | |
| `sheet` | 29 | primitivo radix-vega | |
| `radio-group` | 26 | primitivo radix-vega | |
| `command` | 19 | primitivo radix-vega | Campo que guarda a escolha → `combobox`/`@reui/autocomplete`. `CommandDialog` precisa de `<Command>` em volta (c-command-2). |
| `calendar` | 17 | primitivo radix-vega | Filtro por período → `@reui/date-selector`. Portar pt-BR (`date-fns`) e `max-lg:`. |
| `form` | 17 | `field` radix-vega | `FieldGroup` + `Field` é o padrão de formulário (`frontend.md`). |
| `scroll-area` | 13 | primitivo radix-vega | Tabela rola dentro de `DataGridScrollArea`. |
| `accordion` | 11 | primitivo radix-vega | |
| `sidebar` | 10 | primitivo radix-vega | Portar `max-lg:`. |
| `empty` | 9 | primitivo radix-vega + `@reui/icon-stack` ou `@reui/icon-tile` | |
| `chart` | 7 | primitivo radix-vega | |
| `toggle-group` | 7 | primitivo radix-vega | |
| `progress` | 4 | primitivo radix-vega | Etapas → `@reui/stepper`. |
| `collapsible` | 3 | primitivo radix-vega | |
| `drawer` | 3 | primitivo radix-vega | |
| `bubble` | 2 | primitivo radix-vega | |
| `button-group` | 2 | primitivo radix-vega | |
| `message` | 2 | primitivo radix-vega | |
| `slider` | 2 | primitivo radix-vega | |
| `attachment` | 1 | primitivo radix-vega | Upload → `@reui/use-file-upload` (c-file-upload-2 já existe). |
| `breadcrumb` | 1 | primitivo radix-vega | |
| `combobox` | 1 | primitivo radix-vega | |
| `context-menu` | 1 | primitivo radix-vega | |
| `item` | 1 | primitivo radix-vega | Chegou da `develop` depois do levantamento (combobox de responsável do WhatsApp Studio). |
| `kbd` | 1 | primitivo radix-vega | |
| `input-group` | 0 | primitivo radix-vega | Usado só dentro de `components/ui`. |
| `message-scroller` | 0 | primitivo radix-vega | Usado só dentro de `components/ui`. |
| `toggle` | 0 | primitivo radix-vega | Usado só dentro de `components/ui`. |
| `pagination` | 1 | primitivo radix-vega | Usado em `McpMembersPanel`. |
| `native-select` | 1 | primitivo radix-vega | Usado em `McpMembersPanel`. |

### Mantidos (`reuiMigration.keptUiModules`, nunca legado)

| Módulo | Motivo |
|---|---|
| `avatar` | Já é o avatar da RE UI (`DESIGN.md`). |
| `sonner` | Re-export do toast do Smooth UI. |
| `smoothui/animated-stepper` | Smooth UI. |
| `copy`, `heart`, `moon`, `paperclip`, `settings`, `sun`, `user-round-plus` | Ícones animados (animate-ui). |
| `age-entry-input`, `age-range-input`, `attachment-list`, `connecting-dots`, `nav-link`, `spinner`, `spinner-dots` | Componentes próprios do produto. |
| `date-time-picker` | Próprio do produto. Ao ser reescrito, usar `calendar` radix-vega + `@reui/time-picker`. |

Também ficam fora da migração: `components/smoothui/**` (toast, button-copy, smooth-button…) e `components/animate-ui/**`.

### Padrões que a RE UI resolve

| Hoje | Alvo RE UI |
|---|---|
| Tabelas TanStack próprias (`app/[supabaseId]/components/data-table/*`, `components/data-table.tsx`, tabelas do pipeline) | `@reui/data-grid` (`useTable({ features: dataGridFeatures })`, colunas `ColumnDef<DataGridFeatures, T>`, numéricos com `tabular-nums`) |
| Paginação com linhas por página | `@reui/c-pagination-12`: intervalo "1–25 de 100" calculado do tamanho de página e do total, `aria-label` no `NativeSelect` |
| Paginação dentro do data-grid | `DataGridPagination` |
| Paginação com números de página | `@reui/c-pagination-15` |
| Kanban em `@hello-pangea/dnd` (`components/kanban/KanbanBoard.tsx`) | `@reui/kanban` (sempre com `KanbanOverlay`) |
| Listas reordenáveis em `@dnd-kit` | `@reui/sortable` |
| Filtros montados à mão | `@reui/filters` (já usado) |
| Filtro de período com `react-day-picker` direto | `@reui/date-selector` |
| Escolha de horário | `@reui/time-picker` |
| Campo numérico com incremento | `@reui/number-field` |
| Telefone | `@reui/phone-input` (já usado; valor E.164) |
| Histórico/atividade em ordem cronológica | `@reui/timeline` |
| Fluxo em etapas | `@reui/stepper` (o `animated-stepper` do Smooth UI continua onde já está) |
| Upload de arquivo | `@reui/use-file-upload` |
| Superfície de dados com cabeçalho e painéis | `@reui/frame` |

## Como migrar um arquivo

1. **Entenda o que o shadcn entrega.** Leia a doc do primitivo (`externalDocsUrl` devolvido pelo MCP da RE UI, ou `ui.shadcn.com/docs/components/radix/<nome>`).
2. **Ache o alvo na RE UI.** MCP da RE UI: `search` → `get_component` (API real, nunca adivinhe props) → `get_examples`/`get_example` (leia `agentNotes` e `whenNotToUse`) → `get_install_command`.
3. **Instale com dry-run.** `bunx --bun shadcn@latest add @reui/<item> --dry-run`. Confira que tudo cai em `components/reui/` e recuse qualquer overwrite (regra de `frontend.md`). Primitivo que ainda não existe em `components/reui/` entra aqui, já com os ajustes portados.
4. **Troque o import** de `@/components/ui/<m>` para `@/components/reui/<m>` (ou para o componente RE UI do padrão) e adapte as props.
5. **Remova o arquivo** de `legacyExceptions.uiShadcnLegacyAllowlist` e de `.governance/frozen-allowlists.json`.
6. **Valide** como qualquer mudança visual: `screen-design-gate`, auditoria `impeccable`, `browser-harness` em 360px e desktop, spec E2E com `runResponsiveChecks`, `governance:check-ui` e `governance:check-reui-migration`.

Quando o último consumidor de um módulo migrar, apague `components/ui/<m>.tsx` e tire o módulo de `legacyUiModules`.

### Ajustes que acompanham o primitivo

| Primitivo | Ajuste do projeto a portar |
|---|---|
| `button` | Variante `default` com `btn-primary-accessible`; tamanhos < 44px com par `max-lg:*-11` (`governance:check-ui`). |
| `input`, `toggle` | Par `max-lg:*-11` (`governance:check-ui` cobre também `components/reui/`). |
| `calendar` | Locale pt-BR (`date-fns`) e alvos de toque `max-lg:`. |
| `dialog`, `select`, `sidebar` | Classes `max-lg:` de toque e layout mobile. |
| `tooltip` | Uso de `btn-primary-accessible`. |

### radix, não base

O projeto é `radix-vega`: composição com `asChild`, `Select` com `<SelectItem>`, `ToggleGroup` com `type`. O MCP da RE UI responde no estilo **base** por padrão (`render`, `items`, `multiple`). Configure o MCP com `?style=radix-vega` (ou header `X-Reui-Style: radix-vega`) para receber docs e previews radix; senão, traduza o exemplo antes de usar.

## Riscos conhecidos

- **TanStack Table v9.** O `data-grid` usa a API v9 (`useTable`, `ColumnDef<DataGridFeatures, T>`); o repo está em v8.21.3. Planeje o upgrade das tabelas existentes junto com a primeira migração para `data-grid`.
- **Duplicados.** `alert-dialog`, `badge`, `button` e `dropdown-menu` existem em `components/ui/` e em `components/reui/`. O de `reui/` é o alvo.
- **RE UI importando legado.** `components/reui/filters/*` e `components/reui/cascader/*` ainda importam `@/components/ui/{button,popover,input,scroll-area,tooltip,dropdown-menu,button-group,combobox,spinner}`. Estão na allowlist e migram quando os primitivos chegarem em `components/reui/`.
- **`sonner` direto.** Dez arquivos importam `sonner` sem passar pelo toast do Smooth UI. Fora do escopo deste check.
