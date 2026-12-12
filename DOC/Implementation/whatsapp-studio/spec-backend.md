# SPEC de backend — WhatsApp Studio

Documentos relacionados:
- Visão da feature: [01-feature.md](./01-feature.md)
- SPEC de frontend: [spec-frontend.md](./spec-frontend.md)
- Notas de backend: [03-backend.md](./03-backend.md)
- Notas de frontend: [02-frontend.md](./02-frontend.md)
- Progresso: [04-progresso.md](./04-progresso.md)
- Decisões: [05-decisoes.md](./05-decisoes.md)

---

## Cobertura funcional

| Capacidade | Estado |
| --- | --- |
| Fase 0 — Remoção completa da implementação legada (`OpenWaWhatsAppProvider` e derivados) | Implementado |
| Fase 1 — Schema Prisma enxuto, add-on pago, flag Beta e delegação (`canManageTeamWhatsApp`) | Implementado |
| Fase 2 — Adapter `DApiWhatsAppProvider`, gestão de sessão QR e webhook seguro com idempotência | Implementado |
| Fase 3 — Conversas do time, mensagens simples (texto e mídia), avatar no card do lead, status da pipeline e atribuição SDR/Closer | Implementado |

---

## Arquitetura e fronteiras de código

O backend segue rigorosamente o padrão do Corretor Studio:

`Route (HTTP + Zod + auth/teamAccess) -> UseCase (orquestração + Output) -> [Service (regras complexas / provider D-API)] -> Repository (Prisma)`

- **Regra de dependência:** `UseCases` dependem apenas de interfaces (`IDApiWhatsAppProvider`, `IWhatsAppStudioRepository`), nunca do `prisma` diretamente.
- **Segurança de credenciais:** O token da D-API (`apiKey`) e a `baseUrl` são configuráveis diretamente pelo Backoffice (`/backoffice/whatsapp`, tabela `backoffice_whatsapp_studio_configs`), com fallback opcional para `DAPI_API_KEY`/`DAPI_BASE_URL` em variáveis de ambiente, e nunca são retornados em texto puro para o navegador.
- **Isolamento de provedor:** Nenhum UseCase ou Repository conhece URLs ou headers da D-API; toda a tradução HTTP/SDK fica encapsulada em `DApiWhatsAppProvider`.

---

## Plano de remoção do legado (Fase 0)

Antes de criar os novos artefatos, remover integralmente o módulo legado baseado em OpenWA:

- **Providers, services e UseCases:** `app/api/services/whatsapp/**`, `app/api/useCases/whatsapp/**`, `app/api/useCases/backofficeWhatsApp/**`.
- **Repositories:** `app/api/infra/data/repositories/whatsapp/**`, `app/api/infra/data/repositories/backoffice/whatsapp/**`.
- **Rotas HTTP e crons:** `app/api/v1/teams/[teamId]/whatsapp/**`, `app/api/v1/whatsapp/**`, `app/api/v1/backoffice/whatsapp/**`, `app/api/v1/radar/sync/whatsapp/**`, `app/api/webhooks/whatsapp/openwa/**`, `app/api/queues/whatsapp-radar-events/**`.
- **Frontend legado:** `app/[supabaseId]/whatsapp/**` (inbox antigo, `auto-respostas`, `configuracoes`) e `app/[supabaseId]/components/LeadWhatsAppCard.tsx` (que será recriado de forma limpa).
- **Schema Prisma:** remover os 19 modelos legados (`TeamWhatsAppConfig`, `TeamWhatsAppContact`, `WhatsAppContactIdentity`, `WhatsAppConversation`, `WhatsAppMessage`, `WhatsAppMessageReaction`, `WhatsAppMessageFavorite`, `WhatsAppMessagePin`, `WhatsAppMessageVisibility`, `WhatsAppMessageActionCommand`, `WhatsAppOutboundCommand`, `WhatsAppSyncJob`, `WhatsAppWebhookEvent`, `WhatsAppAuditEvent`, `WhatsAppUsageEvent`, `WhatsAppSendRateLimitWindow`, `WhatsAppAutoResponseRule`, `WhatsAppAutoResponseLog`, `WhatsAppConversationTag`, `WhatsAppConversationTagAssignment`) e seus enums associados.
- **Fronteira preservada (NÃO remover):**
  - `Profile.whatsappPhoneVerifiedAt` e o módulo `bethania-verification` (`app/api/useCases/bethania-verification/**`, `app/api/infra/data/repositories/bethania-verification/**`, `app/api/v1/profiles/[supabaseId]/whatsapp-verification/**`, `app/[supabaseId]/account/features/components/WhatsAppVerificationPanel.tsx`), pois tratam verificação de telefone pessoal do usuário, sem relação com o chat do time.
  - Revisar `app/api/services/teamAutomation/executors/SendWhatsAppMessageExecutor.ts`: desconectar da fila/provider antigo e adaptar ou desabilitar com falha explícita até ser integrado ao novo módulo, garantindo `bun run typecheck` verde.

---

## Regras de negócio

- **R1 — Exclusividade por time (1 número por time):** Cada `Team` possui no máximo 1 registro em `TeamWhatsAppConnection` (`teamId @unique`). O `sessionId` na D-API é determinístico: `team-${teamId}`.
- **R2 — Add-on pago em fase Beta (`betaSlugs` + `chargeDuringBeta` + checkout provider-agnostic):**
  - A feature `whatsapp` é configurada no catálogo com `betaEnabled = true`, **`chargeDuringBeta = true`**, `billedSeparately = true` e `productSlug = "whatsapp"` (já mapeado em `lib/features/feature-product-slug-map.ts`).
  - **Grupo Beta (`betaSlugs`):** usuários no grupo Beta visualizam o item `WhatsApp Studio [Beta]` na navegação e conseguem abrir a página `/${supabaseId}/whatsapp`.
  - **Liberação efetiva (`slugs`):** resolvida pelo motor existente `FeatureAccessService` + `FeatureAccessRepository`, que exige compra/assinatura ativa do add-on `whatsapp` liquidada pelo motor provider-agnostic `PaymentProviderPayment` + webhooks de pagamento (`app/api/webhooks/**`).
  - **Checkout:** reutiliza integralmente `/addon-checkout/[pendingActionId]` (`app/api/v1/addon-checkout/[pendingActionId]/**`). Todas as rotas operacionais do WhatsApp Studio (conexão, conversas, mensagens) exigem `hasTeamFeatureAccess(teamId, "whatsapp")` ativo; sem a compra, retornam `403`.
- **R3 — Matriz de permissões de configuração e delegação:**
  - **Conectar, gerar QR, ativar/desativar e desconectar o WhatsApp do time:** permitido para **Master** do time ou **Manager** com `canManageTeamWhatsApp === true`.
  - **Conceder ou revogar `canManageTeamWhatsApp`:** permitido exclusivamente para o **Master** do time (via fluxo já existente de **Gerenciar Usuários**).
  - **Membros comuns (Operators) e Managers sem delegação:** recebem `403` nas rotas de conexão/configuração.
- **R4 — Conexão compartilhada no time:** Uma vez que o Master (ou Manager delegado) conecta o número via QR Code (`status = "connected"` e `isEnabled = true`), o número conectado serve todo o time.
- **R5 — Conversa simples e tipos de mensagem:**
  - Suporte exclusivo a conversas 1:1 com tipos `text`, `image`, `audio`, `video` e `document`.
  - Na criação da sessão D-API (`POST /api/v1/sessions`), enviar `ignoreGroups: true`, `ignoreStatus: true`, `historySync: false` e `receiveCalls: false`, evitando tráfego de grupos, stories e chamadas no webhook.
- **R6 — Vínculo com Lead e status na pipeline:**
  - Toda conversa pode ter `leadId = null` (sem lead) ou `leadId` apontando para um `Lead` do mesmo `teamId`.
  - Ao receber uma mensagem de um telefone sem conversa prévia no time, o backend normaliza o telefone (somente dígitos) e tenta localizar um Lead único do time com esse telefone; se encontrar, já cria a conversa vinculada (`leadId`); se não encontrar (ou houver ambiguidade), cria com `leadId = null`.
  - Qualquer membro autorizado que enxergue a conversa pode atrelar um Lead do mesmo time (`PATCH .../link-lead`) ou remover o vínculo (`leadId: null`).
  - Todas as respostas de conversa incluem os dados resumidos do Lead atrelado (`id`, `name`, `status` — `LeadStatus` da pipeline) para exibição dos badges em tela.
- **R7 — Foto de perfil do WhatsApp no card do lead:**
  - Ao criar uma conversa ou atrelar um Lead (quando `contactAvatarUrl` ainda estiver vazio ou expirado), o backend consulta `GET /api/v1/contacts/{phone}/avatar?sessionId=team-${teamId}` na D-API e persiste `contactAvatarUrl` em `WhatsAppStudioConversation`.
  - Códigos `NO_PROFILE_PICTURE` e `PROFILE_PICTURE_HIDDEN` da D-API são tratados normalmente como `null` (sem erro). Respostas `429 WHATSAPP_RATE_LIMITED` não bloqueiam o fluxo de chat ou vínculo.
  - O card do lead (`LeadDialog` / `LeadWhatsAppCard`) consome `contactAvatarUrl` da conversa vinculada para exibir a foto real do contato.
- **R8 — Atribuição de conversas (SDR / Closer) e visibilidade estrita:**
  - Cada conversa possui `sdrProfileId` (`String?`) e `closerProfileId` (`String?`).
  - **Visibilidade na listagem e pesquisa (`GET .../conversations`):**
    - **Master, Manager e Backoffice:** visualizam e pesquisam **todas** as conversas do time.
    - **Operator:** visualiza e pesquisa **somente** as conversas onde `sdrProfileId === access.profileId` **OU** `closerProfileId === access.profileId` **OU** conversas **sem dono** (`sdrProfileId === null && closerProfileId === null`). Conversas atribuídas a outros operadores ficam completamente ocultas na listagem, na busca e no acesso direto por `conversationId` (retorna `403`/`404`).
  - **Ação de atribuir (`PATCH .../assign`):**
    - **Operator:** pode apenas assumir uma conversa **sem dono** para **si mesmo** (preenchendo `sdrProfileId` ou `closerProfileId` conforme sua função no time, ou `sdrProfileId` por padrão caso acumule). Tentativa de alterar conversa já atribuída a outro operador retorna `403`.
    - **Manager, Backoffice e Master:** podem atribuir, alterar ou limpar `sdrProfileId` e `closerProfileId` para qualquer Operator ativo do time.
  - Ao atrelar um Lead que já tenha SDR/Closer definidos no CRM, se a conversa ainda estiver sem dono, ela herda esses responsáveis automaticamente.
- **R9 — Segurança e confiabilidade do webhook D-API:**
  - A assinatura HMAC (`X-DAPI-Signature`, HMAC-SHA256 do corpo bruto) e headers próprios da D-API são opcionais e configurados **por conta** (painel D-API, Integrações > Webhooks), não por sessão. Hoje a segurança implementada é:
    1. Token secreto aleatório por conexão (`webhookToken`, 32+ bytes hex) embutido na URL: `POST /api/webhooks/whatsapp/dapi/[webhookToken]`.
    2. Validação estrita de que `payload.sessionId === connection.sessionId`.
    - **Implementado:** a assinatura HMAC é validada na rota. O segredo (`whsec_...`, inclui o prefixo, exibido uma única vez no painel da D-API) é configurado em Backoffice > WhatsApp Studio (`backoffice_whatsapp_studio_configs.webhookSecret`); `DAPI_WEBHOOK_SECRET` e `DAPI_WEBHOOK_SECRET_PREVIOUS` só valem enquanto não houver segredo salvo no Backoffice (com ele salvo, a env anterior é ignorada). Na rotação, salvar um segredo novo guarda o atual em `webhookSecretPrevious` (aceito até "Encerrar rotação"). Se nenhum segredo estiver configurado, a validação fica desligada (a assinatura é opcional na D-API e liga por conta); se o banco não puder ser lido, a rota responde 500 para a D-API retentar. Para ligar: gerar o segredo no painel (Integrações > Webhooks > Assinar os webhooks), salvá-lo no Backoffice e só então ativar a opção no painel.
    - **Validação na rota:** `POST /api/webhooks/whatsapp/dapi/[webhookToken]` lê o corpo bruto (`request.text()`, antes de `JSON.parse`), calcula HMAC-SHA256 e compara em tempo constante com `X-DAPI-Signature` (`lib/whatsapp-studio/webhook-signature.ts`), aceitando segredo atual e anterior. Divergência ou ausência do header com segredo configurado responde `401`. A assinatura vale para todas as conexões da conta e complementa o `webhookToken` e o `sessionId`, não os substitui.
    - **User-Agent:** o valor real é `Deliverify-WhatsApp-API/1.0` (a SPEC citava `Deliverify-Webhook/1.0`, incorreto). A "auditoria por User-Agent" que a R9 descrevia nunca foi implementada e foi removida do escopo, pois o header é facilmente forjável e não substitui a assinatura.
  - `message.delivered` / `message.read` trazem o id em `data.message_id` (não `data.id`).
  - O endpoint responde `200 OK` rapidamente (a D-API aplica timeout de 30s e até 7 retentativas com backoff exponencial de 5s a 160s; `404`/`410` encerram retries permanentemente).
  - Deduplicação idempotente pela chave `externalMessageId` (e `(teamId, externalMessageId)` único no banco).
- **R10 — Ciclo de eventos D-API (`messages.received`, `messages.sent`, `connection.status`):**
  - `messages.received` com `fromMe: false`: mensagem recebida do contato (`direction: "inbound"`), incrementa `unreadCount` e atualiza `lastMessagePreview` / `lastMessageAt`.
  - `messages.received` com `fromMe: true`: mensagem enviada pelo próprio aparelho celular conectado (`direction: "outbound"`), persistida sem incrementar `unreadCount`.
  - `messages.sent`: confirmação de mensagem enviada via API (`status: "sent"`), deduplicada pelo `externalMessageId`.
  - `message.delivered` / `message.read`: atualiza `status` da mensagem para `delivered` / `read`.
  - `connection.qrcode`: atualiza `qrCode` e `qrCodeImage` na conexão (`status = "connecting"`).
  - `connection.status`: atualiza `status` (`connected`, `disconnected`, `logged_out`, `qrcode_timeout`). Em `qrcode_timeout` (hibernação após 45 min sem pedido de QR), mantém a conexão preservada e desperta automaticamente na próxima chamada a `GET /api/v1/sessions/{sessionId}/qr`.

---

## Contratos

### Integração com a D-API (`https://api.d-api.cloud`)

Todas as requisições do servidor usam o header `Authorization: <DAPI_API_KEY>` e `Content-Type: application/json`. Destinatários `to` são sempre normalizados para somente dígitos (`DDI + DDD + número`, sem `+`, ex.: `5511999999999`).

| Operação | Método e rota D-API | Payload / Parâmetros principais |
| --- | --- | --- |
| Criar sessão | `POST /api/v1/sessions` | `{ sessionId: "team-<teamId>", connectionMode: "qr", historySync: false, ignoreGroups: true, ignoreStatus: true, receiveCalls: false, webhookConfig: { enabled: true, type: "single", events: { "connection.qrcode": { enabled: true, webhookUrl }, "connection.status": { enabled: true, webhookUrl }, "messages.received": { enabled: true, webhookUrl }, "messages.sent": { enabled: true, webhookUrl }, "message.delivered": { enabled: true, webhookUrl }, "message.read": { enabled: true, webhookUrl } } } }` |
| Obter / despertar QR Code | `GET /api/v1/sessions/{sessionId}/qr` | Retorna `{ sessionId, status, qrCode, qrCodeImage, qrCodeUpdatedAt }` |
| Consultar estado da sessão | `GET /api/v1/sessions/{sessionId}` | Sincroniza status real da sessão |
| Desconectar sessão | `POST /api/v1/sessions/{sessionId}/disconnect` | Encerra conexão ativa no aparelho |
| Obter avatar do contato | `GET /api/v1/contacts/{phone}/avatar?sessionId=team-<teamId>` | Retorna URL da foto de perfil ou erro controlado (`NO_PROFILE_PICTURE`, `PROFILE_PICTURE_HIDDEN`, `429`) |
| Enviar texto | `POST /api/v1/messages/send/text` | `{ sessionId, to, text }` |
| Enviar imagem | `POST /api/v1/messages/send/image` | `{ sessionId, to, image, caption? }` |
| Enviar áudio | `POST /api/v1/messages/send/audio` | `{ sessionId, to, audio, ptt: true }` |
| Enviar vídeo | `POST /api/v1/messages/send/video` | `{ sessionId, to, video, caption? }` |
| Enviar documento | `POST /api/v1/messages/send/document` | `{ sessionId, to, document, fileName?, mimetype?, caption? }` |

### Endpoints internos (Corretor Studio)

Todos retornam o envelope padrão `Output` (`{ isValid, successMessages, errorMessages, result }`).

| Endpoint | Permissão | Propósito e contrato |
| --- | --- | --- |
| `GET /api/v1/teams/[teamId]/whatsapp-studio/connection` | Membro do time (dados sensíveis de QR apenas Master/Manager delegado) | Retorna estado da conexão (`status`, `isEnabled`, `phoneNumber`, `displayName`, `canManage`, `qrCodeImage` quando conectando) |
| `POST /api/v1/teams/[teamId]/whatsapp-studio/addon-checkout` | Master (ou elegível no grupo Beta para contratação do time) | Cria compra/PendingAction do add-on `whatsapp` (reutilizando motor provider-agnostic) e retorna `{ checkoutUrl: "/addon-checkout/[pendingActionId]" }` |
| `POST /api/v1/teams/[teamId]/whatsapp-studio/connection/connect` | Master ou Manager (`canManageTeamWhatsApp`) | Cria sessão na D-API (se inexistente) e solicita `GET /qr`, retornando QR Code inicial |
| `POST /api/v1/teams/[teamId]/whatsapp-studio/connection/disconnect` | Master ou Manager (`canManageTeamWhatsApp`) | Desconecta a sessão na D-API e marca `status = "disconnected"` |
| `PATCH /api/v1/teams/[teamId]/whatsapp-studio/connection/toggle` | Master ou Manager (`canManageTeamWhatsApp`) | Body `{ isEnabled: boolean }`: ativa/desativa uso do WhatsApp Studio no time |
| `GET /api/v1/teams/[teamId]/whatsapp-studio/conversations` | Membro do time (filtro estrito para Operator) | Query `search?`, `leadId?`, `cursor?`, `limit?`. Retorna conversas com `lead: { id, name, status } \| null`, `sdr`, `closer`, `contactAvatarUrl`, `unreadCount` |
| `POST /api/v1/teams/[teamId]/whatsapp-studio/conversations` | Membro do time | Body `{ leadId?: string, phone?: string, initialMessage?: string }`. Localiza ou cria conversa (se `leadId`, valida pertencimento ao time, vincula e busca avatar; se `initialMessage`, já envia) |
| `GET /api/v1/teams/[teamId]/whatsapp-studio/conversations/[conversationId]/messages` | Membro com acesso à conversa | Query `cursor?`, `limit?`. Lista mensagens paginadas |
| `POST /api/v1/teams/[teamId]/whatsapp-studio/conversations/[conversationId]/messages` | Membro com acesso à conversa | Body `{ type: "text" \| "image" \| "audio" \| "video" \| "document", content?, mediaUrl?, fileName?, mimeType? }`. Envia pela D-API e persiste mensagem |
| `PATCH /api/v1/teams/[teamId]/whatsapp-studio/conversations/[conversationId]/link-lead` | Membro com acesso à conversa | Body `{ leadId: string \| null }`. Atrela ou desatrela lead do time, atualiza avatar do contato e herda SDR/Closer se sem dono |
| `PATCH /api/v1/teams/[teamId]/whatsapp-studio/conversations/[conversationId]/assign` | Operator (só sem dono para si) / Manager, Backoffice, Master (qualquer Operator) | Body `{ sdrProfileId?: string \| null, closerProfileId?: string \| null }` |
| `POST /api/v1/teams/[teamId]/whatsapp-studio/conversations/[conversationId]/read` | Membro com acesso à conversa | Zera `unreadCount` da conversa |
| `POST /api/webhooks/whatsapp/dapi/[webhookToken]` | Público autenticado por `webhookToken` + `sessionId` | Processa eventos da D-API com idempotência e responde `200 OK` |

---

## Dados

### Alteração em `TeamMember`

```prisma
canManageTeamWhatsApp Boolean @default(false)
```

### Novos modelos no `prisma/schema.prisma`

```prisma
enum WhatsAppStudioConnectionStatus {
  disconnected
  connecting
  connected
  logged_out
  qrcode_timeout
}

enum WhatsAppStudioMessageDirection {
  inbound
  outbound
}

enum WhatsAppStudioMessageType {
  text
  image
  audio
  video
  document
}

enum WhatsAppStudioMessageStatus {
  pending
  sent
  delivered
  read
  failed
}

model TeamWhatsAppConnection {
  id                 String                         @id @default(uuid()) @db.Uuid
  teamId             String                         @unique @db.Uuid
  sessionId          String                         @unique @db.Text
  webhookToken       String                         @unique @db.Text
  status             WhatsAppStudioConnectionStatus @default(disconnected)
  isEnabled          Boolean                        @default(true)
  phoneNumber        String?                        @db.Text
  displayName        String?                        @db.Text
  qrCode             String?                        @db.Text
  qrCodeImage        String?                        @db.Text
  connectedAt        DateTime?                      @db.Timestamptz(6)
  disconnectedReason String?                        @db.Text
  createdByProfileId String                         @db.Uuid
  createdAt          DateTime                       @default(now()) @db.Timestamptz(6)
  updatedAt          DateTime                       @updatedAt @db.Timestamptz(6)

  team          Team                        @relation(fields: [teamId], references: [id], onDelete: Cascade)
  conversations WhatsAppStudioConversation[]
}

model WhatsAppStudioConversation {
  id                 String    @id @default(uuid()) @db.Uuid
  teamId             String    @db.Uuid
  connectionId       String    @db.Uuid
  leadId             String?   @db.Uuid
  sdrProfileId       String?   @db.Uuid
  closerProfileId    String?   @db.Uuid
  contactPhone       String    @db.Text
  contactJid         String?   @db.Text
  contactName        String?   @db.Text
  contactAvatarUrl   String?   @db.Text
  lastMessagePreview String?   @db.Text
  lastMessageAt      DateTime? @db.Timestamptz(6)
  unreadCount        Int       @default(0)
  createdAt          DateTime  @default(now()) @db.Timestamptz(6)
  updatedAt          DateTime  @updatedAt @db.Timestamptz(6)

  team       Team                   @relation(fields: [teamId], references: [id], onDelete: Cascade)
  connection TeamWhatsAppConnection @relation(fields: [connectionId], references: [id], onDelete: Cascade)
  lead       Lead?                  @relation(fields: [leadId], references: [id], onDelete: SetNull)
  sdr        Profile?               @relation("WhatsAppStudioSdr", fields: [sdrProfileId], references: [id], onDelete: SetNull)
  closer     Profile?               @relation("WhatsAppStudioCloser", fields: [closerProfileId], references: [id], onDelete: SetNull)
  messages   WhatsAppStudioMessage[]

  @@unique([teamId, contactPhone])
  @@index([teamId, leadId])
  @@index([teamId, sdrProfileId])
  @@index([teamId, closerProfileId])
  @@index([teamId, lastMessageAt(sort: Desc)])
}

model WhatsAppStudioMessage {
  id                String                         @id @default(uuid()) @db.Uuid
  conversationId    String                         @db.Uuid
  teamId            String                         @db.Uuid
  externalMessageId String?                        @db.Text
  direction         WhatsAppStudioMessageDirection
  type              WhatsAppStudioMessageType      @default(text)
  content           String?                        @db.Text
  mediaUrl          String?                        @db.Text
  mediaMimeType     String?                        @db.Text
  mediaFileName     String?                        @db.Text
  status            WhatsAppStudioMessageStatus    @default(sent)
  sentByProfileId   String?                        @db.Uuid
  timestamp         DateTime                       @db.Timestamptz(6)
  createdAt         DateTime                       @default(now()) @db.Timestamptz(6)

  conversation WhatsAppStudioConversation @relation(fields: [conversationId], references: [id], onDelete: Cascade)
  team         Team                       @relation(fields: [teamId], references: [id], onDelete: Cascade)
  sentBy       Profile?                   @relation("WhatsAppStudioSentBy", fields: [sentByProfileId], references: [id], onDelete: SetNull)

  @@unique([teamId, externalMessageId])
  @@index([conversationId, timestamp(sort: Asc)])
}
```

---

## Testes exigidos

| Teste | Escopo | Estado |
| --- | --- | --- |
| Testes unitários de `DApiWhatsAppProvider` | Headers `Authorization`, criação de sessão (`ignoreGroups`, `ignoreStatus`, `webhookConfig`), envio de texto/mídia e tratamento de erros de avatar (`NO_PROFILE_PICTURE`, `429`) | Implementado |
| Testes unitários de permissões e delegação | Add-on/Beta, Master vs Manager com/sem `canManageTeamWhatsApp`, Operator vs Manager/Backoffice/Master na atribuição e filtro estrito de visibilidade | Implementado |
| Testes unitários de webhook D-API | Validação `webhookToken` + `sessionId`, idempotência por `externalMessageId`, `messages.received` (`fromMe: true/false`), `messages.sent`, `message.delivered`, `message.read`, `connection.qrcode` e `connection.status` | Implementado |
| Testes unitários de vínculo com Lead e Avatar | Busca de avatar ao atrelar lead, herança de SDR/Closer sem sobrescrever dono existente, criação por `leadId` e por `phone` | Implementado |
| Testes unitários de assinatura HMAC, arquivamento de mídia e normalização de id | Validação de `X-DAPI-Signature` com rotação, SSRF, limite de tamanho, escopo da URL assinada e id em caixa diferente | Implementado |
| Testes de integração / E2E | Fluxo completo de conexão QR (mock D-API), chat simples, atribuição SDR/Closer, atrelar lead e abertura pelo card do lead | Parcial: specs em `e2e/specs/**/whatsapp*` existem; execução e resultado no CI ainda pendentes |

---

## Pendências

- Validar em ambiente real (número de teste) o formato dos payloads de `messages.sent` e `message.*`, o arquivamento de mídia pela fila e a assinatura HMAC com o segredo real da conta.
- Inspeção visual das telas (`impeccable` e `browser-harness`) e resultado verde do E2E no CI.

## Decisões resolvidas

- **Retenção de mídia recebida (R11):** `media_url` é um link estável `media.d-api.cloud` (redireciona para URL temporária de 15 min), mas a D-API mantém a mídia por tempo limitado. O webhook insere a mensagem com o link original e **publica na fila `whatsapp-studio-media-archive`** (`lib/queues/whatsapp-studio-media-archive.ts`, consumidor `app/api/queues/whatsapp-studio-media-archive/route.ts`, trigger em `vercel.json`, republisher em `queue-processing-failure-republish.ts`). O consumidor (`ArchiveInboundMediaUseCase`) baixa a mídia e a grava no bucket privado `SUPABASE_WHATSAPP_MEDIA_BUCKET` (padrão `whatsapp-media`, caminho `<teamId>/<conversationId>/...`), trocando `mediaUrl` por `storage:<path>`. Falha ao publicar não derruba o webhook (a mensagem fica com o link da D-API). Descarte permanente (host fora da lista, tipo não permitido, mídia acima de 16 MB, HTTP 403/404/410) confirma a mensagem da fila e mantém o link; falha transitória (5xx, timeout, upload) é retentada e, após o máximo de entregas, vai para o outbox de falhas. A listagem de mensagens troca `storage:` por URL assinada de 1 h.
- **Segurança do arquivamento (R11a):**
  - **SSRF:** só `https`, o primeiro salto precisa ser `media.d-api.cloud`, redirecionamentos são seguidos manualmente (máx. 3) e cada destino é revalidado: sem credenciais na URL e sem endereço privado, loopback ou link-local (checagem de IP literal e de DNS). Limite conhecido: a checagem de DNS e o fetch resolvem separado (janela de DNS rebinding); fixar o IP resolvido se o risco justificar.
  - **Tamanho:** download em stream, cancelado ao passar de 16 MB, com ou sem `Content-Length`.
  - **IDOR:** `storage:` é referência interna, criada só pelo arquivador. O webhook descarta `media_url` com esse prefixo, o envio de mensagem o rejeita (400), e a assinatura só ocorre se o caminho começar por `<teamId>/<conversationId>/` da conversa listada e não tiver `..`.
- **Deduplicação por id (R12):** a D-API pode devolver o `id` em caixa diferente entre o retorno do envio e o webhook `messages.sent`. Todo `externalMessageId` é normalizado para maiúsculas (`lib/whatsapp-studio/message-id.ts`) ao gravar, ao deduplicar e ao atualizar status. Mensagens gravadas antes dessa mudança com caixa mista não são migradas (fase Beta, volume baixo).
- Confirmar estratégia de atualização em tempo real no frontend: polling curto (ex.: 4s com conversa aberta) ou Supabase Realtime na tabela `WhatsAppStudioMessage`.
- Confirmar destino de `SendWhatsAppMessageExecutor` (`app/api/services/teamAutomation/executors/SendWhatsAppMessageExecutor.ts`): adaptar para `DApiWhatsAppProvider` ou desabilitar explicitamente na Fase 0.
- **Atualização em tempo real (R13):** polling curto no frontend (`setInterval` em `WhatsAppStudioHook.ts` e `useWhatsAppUnreadCount.ts`). Supabase Realtime fica como evolução se o volume justificar.
- **`SendWhatsAppMessageExecutor` (R14):** desativado de forma explícita; devolve `skipped` com a mensagem "WhatsApp em migração para WhatsApp Studio (D-API)". Integrar a automação ao novo módulo fica fora desta entrega.
- **Grupos (R15):** fora de escopo. A sessão é criada com `ignoreGroups: true` e o webhook descarta eventos com `is_group: true`.
