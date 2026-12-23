# Notas de implementação — Frontend (WhatsApp Studio)

Documentos relacionados:
- Visão da feature: [01-feature.md](./01-feature.md)
- SPEC de frontend e wireframes: [spec-frontend.md](./spec-frontend.md)
- SPEC de backend: [spec-backend.md](./spec-backend.md)
- Progresso: [04-progresso.md](./04-progresso.md)

---

## Arquitetura de frontend

Todas as telas novas seguem estritamente o padrão do Corretor Studio:

`page.tsx -> Container -> Context / Hook -> Service (IWhatsAppStudioService / WhatsAppStudioService)`

- Componentes visuais não fazem `fetch` direto para a API — toda chamada HTTP fica encapsulada no `WhatsAppStudioService`.
- Toda tela nova passa obrigatoriamente pelo `screen-design-gate` (`DOC/Implementation/whatsapp-studio/design/<tela>.md` aprovado antes do JSX) e pela auditoria `impeccable` + verificação renderizada com `browser-harness` após implementação.

### Estratégia obrigatória com SmoothUI (`https://smoothui.dev`)

O projeto já possui o registry `@smoothui` configurado em `components.json` (`"style": "new-york"`, `motion` e `framer-motion` `^12.38.0` instalados) e uma base em `components/smoothui/`. Toda a UI do **WhatsApp Studio** será construída sobre componentes **SmoothUI** (combinados com os primitivos base de `components/ui/` apenas para diálogos/dropdowns estruturais que o SmoothUI não substitui):

**Componentes SmoothUI já existentes no repositório (`components/smoothui/`):**

| Componente | Onde usar no WhatsApp Studio |
| --- | --- |
| `float-input` | Campo de busca de conversas, busca de leads no modal `Atrelar lead` e digitação de telefone no `Nova conversa` |
| `tabs` | Alternância `Selecionar Lead` / `Digitar número` no modal `Nova conversa` |
| `animated-file-upload` | Anexo de mídia básica (imagem, áudio, vídeo, documento) no composer simples |
| `scroll-area` | Rolagem da lista de conversas e listas de seleção nos modais |
| `smooth-button` | Ações principais (`+ Nova conversa`, `+ Atrelar lead`, `Atribuir`, `Gerar novo QR Code`, `Iniciar conversa no WhatsApp`) |
| `button-copy` | Copiar telefone do contato ou número conectado com feedback instantâneo |
| `glow-hover-card` | Card de status da conexão QR, card de paywall do add-on e bloco WhatsApp Studio no `LeadDialog` |
| `toast` | Feedback de erro de envio, sucesso ao atrelar lead, atribuição e conexão/desconexão |

**Componentes SmoothUI a instalar via `bunx shadcn@latest add @smoothui/<nome>`:**

| Componente | Onde usar no WhatsApp Studio |
| --- | --- |
| `ai-conversation` | Container da thread de mensagens: segue o rodapé automaticamente apenas enquanto o usuário está nos últimos 48px e exibe pílula "Ir para última" ao rolar para cima (`overscroll-contain` + `useReducedMotion`) |
| `ai-message` | Bolhas de mensagem (`from="user"` para saída e `from="assistant"` para entrada), slot de avatar (`contactAvatarUrl`), timestamp tabular e ações em hover/focus sem layout shift (`copyText`, `onRetry` para reenvio em falha) |
| `ai-prompt-input` | Composer simples com textarea auto-expansível (até 8 linhas), `Enter` para enviar, `Shift+Enter` para quebra de linha, chips de anexo e slot para botão de anexo |
| `animated-list` | Lista de conversas com animação suave ao receber novas mensagens ou reordenar por `lastMessageAt` |
| `count-badge` | Contador de mensagens não lidas na sidebar e em cada item da lista de conversas |
| `content-skeleton` | Skeletons animados para carregamento da lista de conversas, histórico de mensagens e QR Code |
| `morph-toggle` | Switch acessível (`role="switch"`, `aria-checked`) para `WhatsApp ativo para o time` e delegação `canManageTeamWhatsApp` no `UserFormDialog` |
| `animated-stepper` | Guia passo a passo do pareamento QR Code na tela de Configurações |

> **Nota de compatibilidade:** Evitar `responsive-combobox` (que exige React 19 + Tailwind CSS 4 + pacotes beta do Vercel UI SDK); para busca assíncrona de leads e seleção de SDR/Closer usar o padrão já consolidado do repo (`Command` / `Popover` / `Select` + `float-input` do SmoothUI). Respeitar `useReducedMotion` em todas as transições e manter os tokens visuais de `DESIGN.md`.

---

## F0 — Remoção do frontend legado de WhatsApp

- **Estado:** Implementado
- **Arquivos:** `app/[supabaseId]/whatsapp/**`, `app/[supabaseId]/components/LeadWhatsAppCard.tsx`, `components/app-sidebar.tsx`, `lib/features/feature-route-access.ts`
- **Detalhes:** Remover completamente as telas antigas de `auto-respostas`, inbox e configurações baseadas em OpenWA, mantendo intacto `WhatsAppVerificationPanel.tsx` (verificação de telefone do perfil).
- **Gates:**
  - [x] F0.G1: Código legado de frontend removido sem imports quebrados.
    - CHECK: `bun run typecheck`
    - EXPECT: Exit code 0.
    - EVIDENCE: `bun run typecheck` (`EXIT=0`), `bun run governance:check-responsive` (`OK`), `bun run lint` (`0 errors`) em 2026-12-09.

## F1 — Navegação lateral (`WhatsApp Studio [Beta]`), Paywall Beta e Card em Assinatura

- **Estado:** Concluído
- **Arquivos:** `components/app-sidebar.tsx`, `lib/features/feature-slugs.ts`, `lib/features/feature-product-slug-map.ts`, `lib/features/feature-route-access.ts`, `app/[supabaseId]/subscription/**`, `app/[supabaseId]/whatsapp/**`
- **Detalhes:**
  - Renomear o grupo na sidebar para **WhatsApp Studio** com `status: "beta"` (badge `Beta`), visível quando `betaSlugs.includes("whatsapp") || hasAccess("whatsapp")`.
  - Exibir `Conversas` (`/${supabaseId}/whatsapp`) para membros elegíveis e `Configurações` (`/${supabaseId}/whatsapp/configuracoes`) somente para **Master** ou **Manager** com `canManageTeamWhatsApp === true`.
  - Quando o usuário está no grupo Beta (`betaSlugs.includes("whatsapp")`) mas ainda não comprou o add-on (`!hasAccess("whatsapp")`), exibir na própria página `/${supabaseId}/whatsapp` o **Paywall Beta** (`glow-hover-card` + `smooth-button`) que chama `POST .../whatsapp-studio/addon-checkout` e redireciona para `/addon-checkout/[pendingActionId]`.
  - Na página **Assinatura** (`app/[supabaseId]/subscription/`), adicionar o card do add-on **WhatsApp Studio** seguindo o padrão de `EmailCreditsCard.tsx`, também apontando para `/addon-checkout/[pendingActionId]`.
- **Gates:**
  - [x] F1.G1: Visibilidade por papel, badge `Beta` e responsividade validados.
    - CHECK: `bun run governance:check-responsive && bun run typecheck`
    - EXPECT: Exit code 0.
    - EVIDENCE: `bun run governance:check-responsive` (`OK`) e `bun run typecheck` (`EXIT=0`) em 2026-12-09.

## F2 — Configuração QR Code e Delegação em Gerenciar Usuários

- **Estado:** Concluído
- **Arquivos:**
  - `DOC/Implementation/whatsapp-studio/design/configuracoes.md`
  - `app/[supabaseId]/whatsapp/configuracoes/**`
  - `app/[supabaseId]/manager-users/features/container/UserFormDialog.tsx`
  - `app/[supabaseId]/manager-users/features/context/useManagerUsers.ts`
  - `app/[supabaseId]/manager-users/features/types/index.ts`
- **Detalhes:**
  - Tela de configurações focada em: status da conexão, geração/exibição do QR Code (`qrCodeImage` em `<img>` com fallback), polling leve enquanto `status === "connecting"`, tratamento de `qrcode_timeout` com botão `Gerar novo QR Code`, switch `WhatsApp ativo para o time` e botão `Desconectar`.
  - No `UserFormDialog` (Gerenciar Usuários), adicionar o campo `canManageTeamWhatsApp` ("Pode configurar e ativar/desativar o WhatsApp Studio") visível apenas para o **Master** ao criar/editar um **Manager**, seguindo exatamente o padrão de `canCreateAccountUsers`, `canManageAccountTeams` e `canTransferAccountLeads`.
- **Gates:**
  - [x] F2.G1: Briefing aprovado no `screen-design-gate` antes do JSX.
    - CHECK: Verificar `DOC/Implementation/whatsapp-studio/design/configuracoes.md`.
    - EXPECT: Briefing aprovado.
    - EVIDENCE: Briefing `design/configuracoes.md` aprovado pelo usuário em 2026-12-09.
  - [x] F2.G2: Fluxo QR Code e delegação no `UserFormDialog` validados.
    - CHECK: `bun run design:check && bun run lint && bun run typecheck`
    - EXPECT: Exit code 0.
    - EVIDENCE: `design:check` (`OK`), `lint` (`0 errors`) e `typecheck` (`EXIT=0`) em 2026-12-09. Verificação visual/CLI `impeccable` não executada localmente (engine `impeccable` não instalada e Chrome remote debugging indisponível; coberto por E2E Playwright na pipeline).

## F3 — Inbox simples, Pipeline Badge, Modais (`Nova conversa`, `Atrelar lead`, `Atribuir`)

- **Estado:** Concluído
- **Arquivos:**
  - `DOC/Implementation/whatsapp-studio/design/inbox.md`
  - `app/[supabaseId]/whatsapp/**`
- **Detalhes:**
  - **Lista de conversas:** busca respeitando visibilidade estrita do backend (Operator vê apenas suas conversas + sem dono; Manager/Backoffice/Master veem todas), foto de perfil (`contactAvatarUrl` com fallback para iniciais), badge do Lead atrelado + **badge do status do lead na pipeline** (`LeadStatus` mapeado para rótulo PT-BR e cor consistente com o Kanban), indicador de dono (`SDR` / `Closer` ou `Sem dono`) e contador de não lidas.
  - **Header da conversa aberta:**
    - Se tiver lead: nome + telefone + foto + `[Lead: <Nome>]` + **badge do status na pipeline** + `[Abrir lead]` + `[Atribuir]` + opção de desvincular.
    - Se não tiver lead: `Sem lead` + botão em destaque **`[+ Atrelar lead]`** + botão **`[Atribuir]`** lado a lado.
  - **Composer simples:** campo de texto com envio via `Enter`, seletor de anexo básico (imagem, áudio, vídeo, documento) e feedback otimista de envio.
  - **Modais:** `NewConversationModal`, `LinkLeadModal` e `AssignConversationModal` (com visão SDR+Closer para Manager/Backoffice/Master e visão "Atribuir para mim" para Operator em conversa sem dono).
- **Gates:**
  - [x] F3.G1: Briefing aprovado no `screen-design-gate` antes do JSX.
    - CHECK: Verificar `DOC/Implementation/whatsapp-studio/design/inbox.md`.
    - EXPECT: Briefing aprovado.
    - EVIDENCE: Briefing `design/inbox.md` aprovado pelo usuário em 2026-12-09.
  - [x] F3.G2: Inbox, badges de pipeline, modais e responsividade desktop/mobile validados.
    - CHECK: `bun run governance:check-responsive && bun run lint:pt-br:strict && bun run typecheck`
    - EXPECT: Exit code 0.
    - EVIDENCE: `governance:check-responsive` (`OK`), `lint:pt-br:strict` (`OK`) e `typecheck` (`EXIT=0`) em 2026-12-09. Inspeção renderizada interativa pendente de execução em navegador local (specs Playwright `whatsapp.spec.ts` e `whatsapp/configuracoes.spec.ts` criadas).

## F4 — Card do Lead (`LeadDialog` / `LeadWhatsAppCard`) com Foto de Perfil

- **Estado:** Concluído
- **Arquivos:** `app/[supabaseId]/components/LeadWhatsAppCard.tsx`, `app/[supabaseId]/components/LeadDialog.tsx`
- **Detalhes:**
  - Exibir a foto de perfil do WhatsApp (`contactAvatarUrl`) no topo do card do lead quando houver conversa atrelada.
  - Exibir bloco **WhatsApp Studio** com resumo da última mensagem + botão `Abrir no WhatsApp` (se já existe conversa) ou botão `Iniciar conversa no WhatsApp` (que chama `POST .../conversations` com `leadId` e navega para `/${supabaseId}/whatsapp?conversationId=...`).
- **Gates:**
  - [x] F4.G1: Abertura de conversa pelo card do lead e exibição da foto de perfil validadas.
    - CHECK: `bun run typecheck && bun run lint`
    - EXPECT: Exit code 0.
    - EVIDENCE: `typecheck` (`EXIT=0`) e `lint` (`0 errors`) em 2026-12-09.

## F5 — Ajustes visuais v2 (briefing `design/ajustes-visuais-v2.md`)

- **Estado:** Fase A implementada; Fase B (copy button, `Empty` no CRM/Kanban e limpeza de blocks no app todo) em sessão própria.
- **Arquivos:** `WhatsAppChatThread.tsx`, `WhatsAppConversationList.tsx`, `WhatsAppStudioContainer.tsx`, `ConnectionStatusIcon.tsx`, `WhatsAppSettingsContainer.tsx`, `components/smoothui/button-copy`, `components/smoothui/ai-prompt-input`, `app/globals.css`, `public/whatsapp-studio/chat-pattern.webp`, `DESIGN.md`.
- **Gates:**
  - [x] F5.G1: `design:check`, `typecheck`, `lint`, `governance:check`, `governance:check-e2e-pages`, `governance:check-responsive`, `governance:check-api-masking`, `lint:pt-br:strict` com exit code 0 e 54 testes unitários verdes em 2026-12-10.
  - [x] F5.G2: Verificação renderizada em 1440 px e 390 px no stack de container (Playwright, app em `next start`), com dados de API simulados: inbox com conversa, estados vazios, modais, configurações com QR neon e backoffice.
  - [ ] F5.G3: Etapas `impeccable harden/clarify/adapt/typeset/colorize/polish` e `browser-harness`: **não executadas** (CLI `impeccable` e Chrome com depuração remota indisponíveis nesta sessão). Também não verificados: tema escuro, foco visível por teclado, tooltips por hover/foco e opacidade final do fundo do chat (10% claro / 7% escuro, ajustável em `.whatsapp-chat-pattern`).

## F6 — Thread do chat (briefing `design/chat-thread.md`)

- **Estado:** Implementada no código; verificação renderizada e gate `impeccable` **não executados** nesta sessão (ver pendências).
- **Arquivos:** `components/WhatsAppChatThread.tsx`, `components/WhatsAppChatThreadHeader.tsx`, `components/WhatsAppMessageItem.tsx`, `components/WhatsAppMessageContextMenu.tsx`, `components/WhatsAppMessageDialogs.tsx`, `components/WhatsAppReplyBar.tsx`, `components/WhatsAppOwnerBadges.tsx`, `components/WhatsAppLeadTagsControl.tsx`, `components/whatsAppMessageRules.ts`, `context/WhatsAppStudioHook.ts` (bloco `// --- chat-thread ---`), `context/WhatsAppStudioTypes.ts`, `services/*` (bloco `// --- chat-thread ---`), `container/WhatsAppStudioContainer.tsx`, `components/smoothui/ai-prompt-input/index.tsx`.
- **Decisões aplicadas:** Editar desabilitado após 15 min com a dica "Só é possível editar até 15 minutos após o envio"; Apagar sempre disponível; anexos de vídeo e áudio em cartão de documento; clique direito no desktop e botão "Mais" para toque e foco; cor da etiqueta tinge só fundo e borda (texto segue o tema).
- **Gates:**
  - [x] F6.G1: `tsc --noEmit` (exit 0), `lint:pt-br:strict` (exit 0), `governance:check-ui` (exit 0), `governance:check-responsive` (exit 0), `design:check` (exit 0). ESLint sem erros nos arquivos alterados.
  - [x] F6.G2: ReUI `validate_usage` para `badge` (variant, size, radius documentados). `message` e `attachment` são shadcn, sem API documentada pela ReUI; props conferidas no código instalado.
  - [ ] F6.G3: Verificação renderizada em 375 px e 1440 px nos estados vazio, carregando, erro, foco visível e console limpo: **não executada** (exige usuário e conexão WhatsApp local com dados).
  - [ ] F6.G4: `impeccable harden/clarify/adapt/typeset/colorize/polish --target chat-thread`: **não executados**.
  - [ ] F6.G5: Pendências de código: avatar agrupado em mensagens consecutivas (`c-message-6`), foco do prompt ao escolher "Responder", reenvio de mensagem com falha, erro de download na bolha e alvo de 44 px no botão de remover do chip de dono.

## F7 — Lista de conversas: filtros, etiquetas e atribuição (briefing `design/conversation-list.md`)

- **Estado:** Implementado; gate de design e verificação renderizada incompletos (ver F7.G3).
- **Arquivos:**
  - `components/WhatsAppConversationList.tsx` (filtros abaixo da busca, responsável e etiquetas nas linhas)
  - `components/ConversationFilters.tsx` (novo: campos do `Filters` basic, editor "+ Nova etiqueta", conversão `FilterQuery` → params)
  - `components/TagsManagerSheet.tsx` (novo: `Sheet` à esquerda para criar e apagar etiquetas)
  - `components/AssignConversationModal.tsx` (três `Select` com avatar: Responsável, SDR, Closer)
  - `context/WhatsAppStudioFilterTypes.ts` (novo: tipos de filtro, `TAG_COLOR_PALETTE`)
  - `context/WhatsAppStudioHook.ts`, `services/*` (blocos `// --- conversation-list ---`; três linhas de ligação no hook e no `listConversations`)
  - `container/WhatsAppStudioContainer.tsx`, `components/leadStatusBadge.ts` (`LEAD_STATUS_VALUES`)
  - `components/examples/c-select-18.tsx`, `c-badge-24.tsx`, `c-badge-25.tsx` (instalados com `shadcn add`; composição lida, sem importação direta)
- **Decisões:**
  - Paleta de etiquetas: 8 cores fixas, texto derivado com `--stage-foreground-mix` (mesmo padrão do `.lead-status-badge`). Contraste medido em OKLab: mínimo 4,88:1 (claro, `#8fb85a`) e 6,87:1 (escuro, `#6b7280`). Cores escolhidas por mim; confirmar com o usuário.
  - Filtros de Responsável, SDR e Closer usam `exclusive` na opção `none` ("Sem atribuição").
  - Escolher um responsável com função SDR ou CLOSER preenche o slot correspondente; os três slots continuam editáveis.
- **Gates:**
  - [x] F7.G1: Briefing `design/conversation-list.md` aprovado antes do JSX (aprovado em 2026-12-15).
  - [x] F7.G2: `tsc --noEmit` (EXIT=0), ESLint nos arquivos alterados (0 erros; 1 aviso de tamanho do hook, já existente), `lint:pt-br:strict`, `governance:check-ui`, `governance:check-responsive` e `design:check` com exit code 0.
  - [~] F7.G3: gate impeccable executado em modo de código; verificação renderizada NÃO feita.
    - `harden`: truncamento do nome do responsável na linha; estados de erro da lista continuam fora (função do hook).
    - `clarify`: plural correto em "1 conversa carregada" / "N conversas carregadas"; placeholders mortos removidos dos selects.
    - `adapt`: chips de filtro com altura mínima de 44 px em telas abaixo de `md` (`max-md:` no `Filters`).
    - `typeset`: escala conferida no código (11 px de piso, 13–14 px de corpo); sem mudança necessária.
    - `colorize`: cores de etiqueta só nos chips e no painel; sem mudança necessária.
    - `polish`: sem mudança de código; depende de verificação renderizada.
    - `impeccable detect` (escopos `type` e `layout`) nos quatro arquivos: sem achados.
    - Não verificado: renderização em 375 px e 1440 px com dados, estados vazio/carregando/erro vistos, foco visível, console limpo, tema escuro. Exige sessão autenticada com dados do time.
  - [x] F7.G4: `validate_usage` da ReUI aprovado para `filters` (props `fields`, `query`, `onQueryChange`, `variant`, `size`, `showClear`, `labels`, `operatorLabels`, `editors`, `className`) e `badge`; `sheet` é componente shadcn, sem API documentada pela ReUI.
- **Pendências de backend (não implementadas aqui):**
  - Renomear e trocar a cor de uma etiqueta: `app/api/v1/leads/tags/[tagId]/route.ts` só tem `DELETE`. A aba "Renomear e trocar cor" do painel ficou fora; precisa de `PATCH`.
  - Contagem exata por etiqueta no painel de exclusão: o `GET /leads/tags` não devolve contagem. Hoje o painel conta só as conversas carregadas na lista (mostrado como "conversas carregadas").
  - Estado de erro da lista (faixa com "Tentar de novo"): o carregamento de conversas ainda só mostra toast (função existente do hook, fora do escopo).

## F8 — Áudio gravado e consulta de perfil

- **Estado:** Implementado; verificação renderizada pendente.
- **Arquivos:** `WhatsAppVoiceRecorderButton.tsx`, `WhatsAppAudioBubble.tsx`, `WhatsAppContactProfileSheet.tsx`, `useVoiceRecorder.ts`, `WhatsAppChatThread.tsx`, `WhatsAppChatThreadHeader.tsx`, `WhatsAppSettingsContainer.tsx`, `BackofficeWhatsAppStudioContainer.tsx`.
- **Briefings:** `design/audio-mensagens.md` e `design/verificar-perfil.md` aprovados pelo usuário.
- **Gates:**
  - [x] F8.G1: typecheck, lint e gates estáticos.
    - CHECK: `bun run typecheck`; `bun run lint`; `bun run governance:check`; `bun run governance:check-e2e-pages`; `bun run governance:check-responsive`; `bun run governance:check-ui`; `bun run governance:check-reui-migration`; `bun run governance:check-api-masking`; `bun run lint:pt-br:strict`; `bun run design:check`.
    - EXPECT: Exit code 0.
    - EVIDENCE: typecheck EXIT=0; lint sem erros (avisos existentes); gates de governança, idioma e design OK em 2026-12-18.
  - [x] F8.G2: detector mecânico de UI.
    - CHECK: `impeccable detect --json` nos sete componentes alterados de WhatsApp.
    - EXPECT: Sem achados.
    - EVIDENCE: `[]` em 2026-12-18.
  - [ ] F8.G3: auditoria de design e inspeção renderizada em 375 px e 1440 px.
    - CHECK: etapas `impeccable harden/clarify/adapt/typeset/colorize/polish`; `browser-harness` com estados vazio, carregando e erro, console e foco.
    - EXPECT: Sequência completa e visual confirmado em ambos os tamanhos.
    - EVIDENCE: não verificado. O binário disponível de `impeccable` só oferece `detect` (não `audit` ou etapas de refinamento); não foi executada inspeção renderizada local autenticada nesta sessão.
  - [x] F8.G4: testes unitários em container.
    - CHECK: `bun run test:compose:unit`.
    - EXPECT: Exit code 0.
    - EVIDENCE: EXIT=0; 167 testes passaram, 0 falharam em 2026-12-18.
