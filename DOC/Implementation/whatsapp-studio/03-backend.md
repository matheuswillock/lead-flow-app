# Notas de implementação — Backend (WhatsApp Studio)

Documentos relacionados:
- Visão da feature: [01-feature.md](./01-feature.md)
- SPEC de backend: [spec-backend.md](./spec-backend.md)
- SPEC de frontend: [spec-frontend.md](./spec-frontend.md)
- Progresso: [04-progresso.md](./04-progresso.md)

---

## B0 — Remoção do legado de WhatsApp

- **Estado:** Implementado
- **Objetivo:** Derrubar 100% da implementação antiga (`OpenWaWhatsAppProvider`, UseCases, crons, filas, backoffice/whatsapp, radar/sync/whatsapp e modelos Prisma antigos) sem quebrar `bethania-verification` nem o build do projeto.
- **Arquivos alvo da remoção:**
  - `app/api/services/whatsapp/**`
  - `app/api/useCases/whatsapp/**` e `app/api/useCases/backofficeWhatsApp/**`
  - `app/api/infra/data/repositories/whatsapp/**` e `app/api/infra/data/repositories/backoffice/whatsapp/**`
  - `app/api/v1/teams/[teamId]/whatsapp/**`, `app/api/v1/whatsapp/**`, `app/api/v1/backoffice/whatsapp/**`, `app/api/v1/radar/sync/whatsapp/**`
  - `app/api/webhooks/whatsapp/openwa/**` e `app/api/queues/whatsapp-radar-events/**`
  - `prisma/schema.prisma` (19 modelos legados `WhatsApp*` e seus enums)
- **Gates:**
  - [x] B0.G1: Remover código e modelos legados preservando `bethania-verification` e tratando referências em `SendWhatsAppMessageExecutor` e `lib/queues/queue-processing-failure-republish.ts`.
    - CHECK: `bun run typecheck && bun run governance:check`
    - EXPECT: Exit code 0 sem violações de fronteira ou imports órfãos.
    - EVIDENCE: `bun run typecheck` (`EXIT=0`), `bun run governance:check` (`OK`), `bun run lint` (`0 errors`) em 2026-12-09.

## B1 — Schema Prisma, Add-on e Delegação de Manager

- **Estado:** Implementado
- **Objetivo:** Criar a base de dados limpa e os guards de autorização.
- **Arquivos:**
  - `prisma/schema.prisma` (`TeamMember.canManageTeamWhatsApp`, `TeamWhatsAppConnection`, `WhatsAppStudioConversation`, `WhatsAppStudioMessage`) e `supabase/migrations/20261209184000_whatsapp_studio_foundation.sql`
  - `lib/env/validation.ts` (`DAPI_API_KEY`, `DAPI_BASE_URL` opcional com default `https://api.d-api.cloud`)
  - `lib/features/feature-slugs.ts`, `lib/features/feature-product-slug-map.ts`, `lib/features/feature-route-access.ts` (removidos slugs de `WHATSAPP_AUTO_RESPONSES` e mantidos `WHATSAPP` e `WHATSAPP_SETTINGS` mapeados para `productSlug: "whatsapp"`)
  - `lib/whatsapp-studio/access.ts` (regras puras de `canManageWhatsAppConnection`, `canViewWhatsAppConversation`, `canAssignWhatsAppConversation` e `resolveOperatorSelfAssignTarget`)
  - `app/api/v1/utils/teamAccess.ts` (expõe `canManageTeamWhatsApp` em `TeamAccess`)
  - `app/api/v1/teams/[teamId]/whatsapp-studio/addon-checkout/route.ts` e `CreateWhatsAppStudioAddonCheckoutUseCase.ts` (gera checkout provider-agnostic reutilizando `PlatformCheckoutUseCase` -> `/addon-checkout/[pendingActionId]`)
- **Gates:**
  - [x] B1.G1: Schema validado e migration local gerada sem erros.
    - CHECK: `bunx prisma validate`
    - EXPECT: Exit code 0.
    - EVIDENCE: `bunx prisma validate` (`The schema at prisma/schema.prisma is valid`) e `supabase/migrations/20261209184000_whatsapp_studio_foundation.sql` criada em 2026-12-09.
  - [x] B1.G2: Guards de acesso (add-on, Beta, delegação de Manager e filtro estrito de Operator) cobertos por testes unitários.
    - CHECK: `bun test`
    - EXPECT: Todos os casos de autorização passam.
    - EVIDENCE: `10 pass, 0 fail, 23 expect() calls` em `lib/whatsapp-studio/access.test.ts` e `CreateWhatsAppStudioAddonCheckoutUseCase.test.ts`, `typecheck` (`EXIT=0`), `governance:check` (`OK`), `governance:check-api-masking` (`OK`) em 2026-12-09.

## B2 — Provider D-API e Gestão de Conexão QR

- **Estado:** Implementado
- **Objetivo:** Encapsular chamadas REST à D-API e expor os UseCases/rotas de conexão por time.
- **Arquivos:**
  - `app/api/services/whatsappStudio/provider/IDApiWhatsAppProvider.ts`
  - `app/api/services/whatsappStudio/provider/DApiWhatsAppProvider.ts`
  - `app/api/infra/data/repositories/whatsappStudio/IWhatsAppStudioRepository.ts`
  - `app/api/infra/data/repositories/whatsappStudio/WhatsAppStudioRepository.ts`
  - `app/api/useCases/whatsappStudio/WhatsAppStudioConnectionUseCase.ts`
  - `app/api/v1/teams/[teamId]/whatsapp-studio/connection/{route,connect,disconnect,toggle}/route.ts`
- **Detalhes críticos de implementação:**
  - `WhatsAppStudioConnectionUseCase.connect` gera `webhookToken` seguro se não existir, cria a sessão na D-API (`sessionId: "team-${teamId}"`, `ignoreGroups: true`, `ignoreStatus: true`, `historySync: false`, `receiveCalls: false`) e chama `GET /sessions/{sessionId}/qr`.
  - Se a sessão já existir na D-API (retorno `409` ou estado `qrcode_timeout`), apenas chama `GET /sessions/{sessionId}/qr` para despertar/recuperar o QR atual.
- **Gates:**
  - [x] B2.G1: `DApiWhatsAppProvider` e UseCases de conexão cobertos por testes unitários.
    - CHECK: `bun test`
    - EXPECT: Payloads, header `Authorization`, tratamento de erro e segurança (sem expor `DAPI_API_KEY`) validados.
    - EVIDENCE: `22 pass, 0 fail` (incluindo `DApiWhatsAppProvider.test.ts` e `WhatsAppStudioConnectionUseCase.test.ts`), `typecheck` (`EXIT=0`) em 2026-12-09.

## B3 — Webhook D-API (`connection.*`, `messages.*`, `message.*`)

- **Estado:** Implementado
- **Objetivo:** Receber eventos da D-API com segurança por token de rota, idempotência e baixa latência.
- **Arquivos:**
  - `app/api/webhooks/whatsapp/dapi/[webhookToken]/route.ts`
  - `app/api/useCases/whatsappStudio/ProcessDApiWebhookUseCase.ts`
- **Detalhes críticos de implementação:**
  - Busca `TeamWhatsAppConnection` por `webhookToken` e valida `payload.sessionId === connection.sessionId`. Se inválido, retorna `404` (para encerrar retentativas da D-API em tokens inválidos).
  - Deduplica mensagens por `(teamId, externalMessageId)`.
  - Em `messages.received` (`fromMe: false`), se for conversa nova, normaliza telefone, tenta match único de `Lead` no `teamId` e dispara busca de avatar (`GET /contacts/{phone}/avatar`).
- **Gates:**
  - [x] B3.G1: Processamento de todos os eventos mapeados (`connection.qrcode`, `connection.status`, `messages.received`, `messages.sent`, `message.delivered`, `message.read`) validado com testes unitários.
    - CHECK: `bun test`
    - EXPECT: Idempotência e transições de status verdes.
    - EVIDENCE: `ProcessDApiWebhookUseCase.test.ts` verde (`22 pass, 0 fail`), `governance:check` (`OK`), `typecheck` (`EXIT=0`) em 2026-12-09.

## B4 — Conversas simples, Mensagens, Avatar, Pipeline Status e Atribuição

- **Estado:** Concluído
- **Objetivo:** Implementar a camada de conversa simples com vínculo de Lead, foto no card do lead, badge de status da pipeline e atribuição SDR/Closer.
- **Arquivos:**
  - `app/api/useCases/whatsappStudio/whatsappStudioUseCaseHelpers.ts` (helpers compartilhados de acesso, DTOs e avatar)
  - `app/api/useCases/whatsappStudio/ListConversationsUseCase.ts` (aplica filtro estrito para Operator e inclui `lead.status`, `sdr`, `closer`, `contactAvatarUrl`)
  - `app/api/useCases/whatsappStudio/StartOrGetConversationUseCase.ts` (aceita `leadId` ou `phone`, cria conversa, busca avatar e envia `initialMessage` se informada)
  - `app/api/useCases/whatsappStudio/SendMessageUseCase.ts` (valida acesso à conversa, envia via `DApiWhatsAppProvider` e persiste)
  - `app/api/useCases/whatsappStudio/LinkConversationLeadUseCase.ts` (atrela/desatrela `leadId`, atualiza `contactAvatarUrl` e herda SDR/Closer do lead se conversa sem dono)
  - `app/api/useCases/whatsappStudio/AssignConversationUseCase.ts` (aplica regra Operator vs Manager/Backoffice/Master)
  - `app/api/v1/teams/[teamId]/whatsapp-studio/conversations/**`
- **Gates:**
  - [x] B4.G1: Todos os endpoints e regras de negócio validados com typecheck, governance e testes.
    - CHECK: `bun run typecheck && bun run governance:check && bun run governance:check-api-masking && bun test`
    - EXPECT: Exit code 0.
    - EVIDENCE: `bun test` (32 pass, 0 fail), `typecheck`, `governance:check`, `governance:check-api-masking`, `lint` e `lint:pt-br:strict` aprovados com exit code 0.
