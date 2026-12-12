# Progresso — WhatsApp Studio

## Estado da entrega

- **Branch:** `feature/whatsapp-d-api` (worktree `.claude/worktrees/whatsapp-d-api`, baseada em `origin/develop` @ `4eb257e5e`)
- **Estado geral:** B0–B4 e F1–F4 implementados (ver registro cronológico); pendentes a validação visual, o E2E 3/4 e o Quality Gate do CI, e a validação dos payloads contra a D-API real
- **Push:** PR #1525 aberto contra `develop`

## Árvore de execução

- **Documentação e alinhamento visual** — Em andamento (wireframes aguardando aprovação)
- **B0 / F0 — Remoção do legado** — Implementado
- **B1 — Schema, Add-on pago e Delegação de Manager** — Implementado
- **B2 — Provider D-API e Conexão QR** — Implementado
- **B3 — Webhook D-API** — Implementado
- **B4 — Conversas simples e Vínculo com Lead** — Implementado
- **F1 — Sidebar WhatsApp Studio (Beta) e Paywall** — Implementado
- **F2 — Tela de Configuração e QR Code** — Implementado
- **F3 — Inbox simples, Nova conversa e Atrelar lead** — Implementado
- **F4 — Ação no Card do Lead (`LeadDialog`)** — Implementado

## Auditoria

| Verificação | Comando | Resultado |
| --- | --- | --- |
| Base da worktree em `origin/develop` | `git log -1 --oneline` | `4eb257e5e Merge pull request #1521 from matheuswillock/feature/backoffice-user-email-logs` |
| Inventário legado WhatsApp (rotas, services, UseCases, Prisma) | `find app/api -iname "*whatsapp*"` e `grep -nE "^model .*WhatsApp" prisma/schema.prisma` | Confirmada existência de `OpenWaWhatsAppProvider`, ~40 rotas em `app/api/v1/**`, `app/api/webhooks/whatsapp/openwa` e 19 modelos `WhatsApp*` em `prisma/schema.prisma` |
| Padrão de delegação em `TeamMember` | `grep -nC 5 "canCreateAccountUsers" prisma/schema.prisma` | Confirmadas flags booleanas (`canCreateAccountUsers`, `canManageAccountTeams`, `canTransferAccountLeads`) em `TeamMember` |
| Badge Beta na sidebar | `grep -nC 3 -i "beta" components/app-sidebar.tsx` | Confirmado suporte nativo a `status: "beta"` e `showsBetaLabel` |
| Documentação oficial D-API | Consulta via MCP `d-api-docs` | Lidos guias de WhatsApp não oficial, webhooks, comandos assíncronos e mapa OpenAPI |

## Registro cronológico (append-only)

- **2026-12-09:** Criação da worktree `.claude/worktrees/whatsapp-d-api` (`feature/whatsapp-d-api`) a partir de `origin/develop` (`4eb257e5e`), conexão do MCP `d-api-docs` e geração inicial da documentação completa em `DOC/Implementation/whatsapp-studio/` com regras de negócio, arquitetura backend/frontend e wireframes de baixa fidelidade.
- **2026-12-09 (ajuste de wireframe):** Movida a delegação de Manager (`canManageTeamWhatsApp`) para dentro do fluxo existente de **Gerenciar Usuários** (`UserFormDialog`), junto às flags `canCreateAccountUsers`, `canManageAccountTeams` e `canTransferAccountLeads`, removendo a seção duplicada da tela de configurações do WhatsApp Studio.
- **2026-12-09 (foto no card do lead + atribuição SDR/Closer):** Adicionada exibição da foto de perfil do WhatsApp (`contactAvatarUrl`) no card do lead quando atrelado, regra de atribuição de conversas para **SDR** e **Closer** (visibilidade estrita para Operators e controle total para Manager/Backoffice/Master) e novo wireframe do modal **Atribuir conversa** acionado pelo botão ao lado do Lead no chat.
- **2026-12-09 (badges de status na pipeline):** Adicionados badges com o status do lead na pipeline (`LeadStatus`) na lista de conversas e no cabeçalho da conversa aberta (desktop e mobile) sempre que houver lead atrelado.
- **2026-12-09 (especificação profunda de implementação):** Atualizados `spec-backend.md`, `03-backend.md` e `02-frontend.md` com o plano completo de teardown da Fase 0, contratos exatos da D-API (sessão, QR, avatar, mensagens simples, webhook sem HMAC com idempotência), schema Prisma completo, matriz de permissões/visibilidade estrita e plano de frontend por etapas.
- **2026-12-09 (levantamento SmoothUI):** Estudada 100% da documentação do SmoothUI (`llms.txt` e `llms-full.txt`), inventariados os componentes já existentes em `components/smoothui/` e mapeados os novos componentes (`ai-conversation`, `ai-message`, `ai-prompt-input`, `animated-list`, `count-badge`, `content-skeleton`, `morph-toggle`, `animated-stepper`) em `02-frontend.md` e `spec-frontend.md`, com alerta de compatibilidade evitando `responsive-combobox`.
- **2026-12-09 (Fase 0 concluída):** Removida a implementação legada de WhatsApp (`app/api/services/whatsapp`, `app/api/useCases/whatsapp`, `app/api/useCases/backofficeWhatsApp`, `app/api/infra/data/repositories/whatsapp`, `app/api/infra/data/repositories/backoffice/whatsapp`, `app/api/v1/teams/[teamId]/whatsapp`, `app/api/v1/whatsapp`, `app/api/v1/backoffice/whatsapp`, `app/api/v1/radar/sync/whatsapp`, `app/api/webhooks/whatsapp/openwa`, `app/api/queues/whatsapp-radar-events`, `app/[supabaseId]/whatsapp`, `app/backoffice/(app)/whatsapp`, `hooks/useWhatsAppRealtime.ts`, `lib/env/openwa-env.test.ts`, helpers OpenWA de `lib/whatsapp/*`, entradas no `vercel.json`, allowlists em `.governance/ai-governance.config.json` e 19 modelos legados do `prisma/schema.prisma`), preservando `bethania-verification` e helpers compartilhados. Validação: `typecheck` (`EXIT=0`), `governance:check` (`OK`), `governance:check-e2e-pages` (`OK`), `governance:check-responsive` (`OK`), `governance:check-api-masking` (`OK`), `lint:pt-br:strict` (`OK`) e `lint` (`EXIT=0`, `0 errors`).
- **2026-12-09 (fluxo de contratação add-on + Beta):** Registrado em `spec-backend.md`, `spec-frontend.md`, `02-frontend.md` e `03-backend.md` o uso do motor existente `FeatureAccessService` (`betaSlugs` + `chargeDuringBeta: true`) e do checkout `/addon-checkout/[pendingActionId]`, com pontos de contratação tanto em `/${supabaseId}/subscription` quanto no paywall da própria página `/${supabaseId}/whatsapp`.
- **2026-12-09 (Fase 1 concluída):** Adicionados `TeamMember.canManageTeamWhatsApp`, `TeamWhatsAppConnection`, `WhatsAppStudioConversation` e `WhatsAppStudioMessage` em `prisma/schema.prisma` + migration local `supabase/migrations/20261209184000_whatsapp_studio_foundation.sql`; adicionadas variáveis `DAPI_API_KEY`/`DAPI_BASE_URL` em `lib/env/validation.ts`; removidas referências de `WHATSAPP_AUTO_RESPONSES`; exposto `canManageTeamWhatsApp` em `TeamAccess`; implementados `lib/whatsapp-studio/access.ts`, `WhatsAppStudioRepository`, `CreateWhatsAppStudioAddonCheckoutUseCase` e `POST /api/v1/teams/[teamId]/whatsapp-studio/addon-checkout`. Validação: `prisma validate` (OK), `bun test` (`10 pass, 0 fail`), `typecheck` (`EXIT=0`), `governance:check` (`OK`), `governance:check-api-masking` (`OK`), `lint:pt-br:strict` (`OK`).
- **2026-12-09 (Fase 2 concluída):** Implementados `IDApiWhatsAppProvider`/`DApiWhatsAppProvider`, `WhatsAppStudioRepository` (conexão, match único de lead por telefone, conversa, mensagem idempotente, avatar), `WhatsAppStudioConnectionUseCase` + rotas `/connection`, `/connection/connect`, `/connection/disconnect`, `/connection/toggle`, e `ProcessDApiWebhookUseCase` + `POST /api/webhooks/whatsapp/dapi/[webhookToken]`. Validação: `bun test` (`22 pass, 0 fail`), `typecheck` (`EXIT=0`), `governance:check` (`OK`), `governance:check-api-masking` (`OK`), `lint:pt-br:strict` (`OK`).
- **2026-12-09 (Configuração de tokens D-API no Backoffice):** Criado modelo `BackofficeWhatsAppStudioConfig` (`supabase/migrations/20261209192000_backoffice_whatsapp_studio_config.sql`), `BackofficeWhatsAppStudioConfigUseCase`, rota `GET/PUT /api/v1/backoffice/whatsapp-studio/config`, leitura dinâmica no `DApiWhatsAppProvider` com fallback opcional para env, e página `/backoffice/whatsapp` no menu lateral do Backoffice com SmoothUI.

## Pendências que bloqueiam

- Resultado verde do E2E (shard 3/4) e do Quality Gate no CI do PR #1525.
- Inspeção visual das telas com `impeccable` e `browser-harness` (não executada).
- Validação com a D-API real (número de teste): payloads de `messages.sent` e `message.*`, arquivamento de mídia pela fila e assinatura HMAC com o segredo da conta.
- Aplicar a migration `20261212002017_whatsapp-studio-webhook-secret` (só pelo pipeline pós-merge) e, então, salvar o segredo em Backoffice > WhatsApp Studio antes de ativar a assinatura no painel da D-API.

## Gates raiz

- [ ] R1: Aprovar wireframes e decisões de produto antes de iniciar a Fase 0 (remoção do legado).
  - CHECK: Confirmação explícita do owner sobre `spec-frontend.md` e `spec-backend.md`.
  - EXPECT: Wireframes e pendências resolvidos.
  - EVIDENCE: Não verificado
- [ ] R2: Validação completa de backend e schema após implementação.
  - CHECK: `bunx prisma validate && bun run typecheck && bun run lint && bun run governance:check && bun run governance:check-api-masking && bun test`
  - EXPECT: Todos os comandos retornam exit code 0.
  - EVIDENCE: Não verificado
- [ ] R3: Validação completa de frontend, design, responsividade e PT-BR.
  - CHECK: `bun run design:check && bun run governance:check-responsive && bun run governance:check-e2e-pages && bun run lint:pt-br:strict`
  - EXPECT: Todos os comandos retornam exit code 0.
  - EVIDENCE: Não verificado
- [ ] R4: Verificação renderizada em stack containerizada (`docker-compose.test.yml`) e `browser-harness` + auditoria `impeccable`.
  - CHECK: `bun run test:compose:e2e` e inspeção visual das telas.
  - EXPECT: Fluxos críticos verdes e UI aprovada.
  - EVIDENCE: Não verificado

- **2026-12-09 — Fase 3 (B4 — Conversas, Mensagens, Avatar, Status da Pipeline e Atribuição SDR/Closer):**
  - Implementados `ListConversationsUseCase`, `StartOrGetConversationUseCase`, `SendMessageUseCase`, `LinkConversationLeadUseCase` e `AssignConversationUseCase` com helpers compartilhados em `whatsappStudioUseCaseHelpers.ts`.
  - Criadas rotas `/api/v1/teams/[teamId]/whatsapp-studio/conversations` (`GET`/`POST`), `[conversationId]/messages` (`GET`/`POST`), `[conversationId]/link-lead` (`PATCH`), `[conversationId]/assign` (`PATCH`) e `[conversationId]/read` (`POST`).
  - Validados 32 testes unitários em `lib/whatsapp-studio/`, `app/api/services/whatsappStudio/` e `app/api/useCases/whatsappStudio/`.
- **2026-12-09 — Fase 4 (F1–F4 — Frontend SmoothUI, Sidebar, Assinatura, Delegação e Card do Lead):**
  - Aprovados os briefings `design/inbox.md` e `design/configuracoes.md` pelo usuário (`screen-design-gate`).
  - Implementadas telas `/${supabaseId}/whatsapp` (Inbox + Paywall Beta + Modais Nova Conversa / Atrelar Lead / Atribuir) e `/${supabaseId}/whatsapp/configuracoes` (QR Code + `AnimatedStepper` + `MorphToggle`) usando SmoothUI.
  - Atualizada sidebar (`WhatsApp Studio` `[Beta]` + badge de não lidas em `useWhatsAppUnreadCount`), card na página Assinatura (`WhatsAppStudioAddonCard`), delegação `canManageTeamWhatsApp` no `UserFormDialog` + `ManagerAccountUsersUseCase`, foto de perfil + CTA em `LeadWhatsAppCard.tsx` e specs E2E (`whatsapp.spec.ts` e `whatsapp/configuracoes.spec.ts`).
  - Validados `design:check`, `governance:check`, `governance:check-e2e-pages`, `governance:check-responsive`, `governance:check-api-masking`, `lint:pt-br:strict`, `typecheck` (`EXIT=0`), `lint` (`0 errors`) e `bun test` (`32 pass`). Limitação: engine CLI `impeccable` e Chrome remote debugging indisponíveis nesta sessão (sem inspeção visual interativa local).
- **2026-12-10 — Revisão do PR #1525 contra a documentação da D-API:**
  - Corrigido `message.delivered` / `message.read`: o id vem em `data.message_id` (o código lia `data.id`, então o status nunca atualizava). Teste ajustado para o payload real.
  - Atualizados `spec-backend.md` e `01-feature.md`: HMAC `X-DAPI-Signature` é opcional e por conta (decisão de ligar e validar o corpo bruto na rota, ainda a implementar); `User-Agent` real é `Deliverify-WhatsApp-API/1.0` e a "auditoria por User-Agent" nunca existiu.
  - Mídia recebida arquivada no bucket privado `whatsapp-media` via fila `whatsapp-studio-media-archive` (download fora do request do webhook), com URL assinada na listagem; falha mantém o link da D-API. Endurecido contra SSRF (host da D-API + redirecionamentos revalidados + IP público), estouro de tamanho (stream, 16 MB) e acesso cross-tenant (`storage:` só do arquivador, assinatura restrita a time/conversa).
  - `externalMessageId` normalizado para maiúsculas na gravação, na deduplicação e nos status (`lib/whatsapp-studio/message-id.ts`).
  - Cabeçalho deste documento sincronizado com o registro (B4 e F1–F4 estavam "Não iniciado").
  - Pendentes: HMAC na rota, validação com payloads reais, E2E 3/4 e Quality Gate do CI, inspeção visual.
- **2026-12-10 — HMAC do webhook e sincronização dos docs:**
  - Implementada a validação de `X-DAPI-Signature` na rota do webhook (`lib/whatsapp-studio/webhook-signature.ts`, `DAPI_WEBHOOK_SECRET` e `DAPI_WEBHOOK_SECRET_PREVIOUS` em `lib/env/validation.ts`), com testes. Desligada enquanto a variável não estiver definida.
  - `README.md`, `spec-frontend.md` e a tabela de testes do `spec-backend.md` sincronizados com o código; decisões R13 (polling), R14 (executor desativado) e R15 (grupos fora de escopo) registradas.

- **2026-12-11 — Segredo do webhook configurável pelo Backoffice e seed:**
  - O segredo HMAC (`whsec_...`) e o anterior (rotação) passam a ser salvos em `backoffice_whatsapp_studio_configs` (`webhookSecret`, `webhookSecretPrevious`), editáveis em Backoffice > WhatsApp Studio. O valor do Backoffice vence; `DAPI_WEBHOOK_SECRET(_PREVIOUS)` só valem enquanto não houver segredo salvo lá. Gravar um segredo novo move o atual para "anterior"; "Encerrar rotação" limpa o anterior. Falha ao ler o banco responde 500 (a D-API retenta) em vez de desligar a validação.
  - Seed do backoffice sem a feature legada `whatsapp-auto-responses` e com a descrição do produto citando a D-API. Linhas já existentes no banco não são removidas pelo seed.
