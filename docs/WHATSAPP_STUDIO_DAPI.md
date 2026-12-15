# WhatsApp Studio (D-API) — Arquitetura e Funcionamento

Este documento descreve como a integração do **WhatsApp Studio** com a **D-API** funciona no Corretor Studio, cobrindo credenciais no Backoffice, fluxo de conexão via QR Code, envio/recebimento de mensagens, webhooks HMAC, atribuição de conversas e notificações visuais.

---

## 1. Visão geral da arquitetura

O módulo segue o padrão canônico do repositório:

- **Backend:** `Route -> UseCase -> Provider/Repository -> Prisma`
  - **Provider HTTP:** `DApiWhatsAppProvider` (`app/api/services/whatsappStudio/provider/DApiWhatsAppProvider.ts`) implementa `IDApiWhatsAppProvider`.
  - **Repository:** `WhatsAppStudioRepository` (`app/api/infra/data/repositories/whatsappStudio/WhatsAppStudioRepository.ts`) implementa `IWhatsAppStudioRepository`.
  - **UseCases:** em `app/api/useCases/whatsappStudio/` (`BackofficeWhatsAppStudioConfigUseCase`, `WhatsAppStudioConnectionUseCase`, `ProcessDApiWebhookUseCase`, `ListConversationsUseCase`, `StartOrGetConversationUseCase`, `SendMessageUseCase`, `AssignConversationUseCase`, `LinkConversationLeadUseCase`, `ArchiveInboundMediaUseCase`, `CreateWhatsAppStudioAddonCheckoutUseCase`).
  - **Rotas:**
    - Backoffice: `/api/v1/backoffice/whatsapp-studio/config`
    - Produto (por time): `/api/v1/teams/[teamId]/whatsapp-studio/**`
    - Webhook D-API: `POST /api/webhooks/whatsapp/dapi/[webhookToken]`
- **Frontend:** `page -> Container -> Context/Hook -> Service`
  - **Backoffice:** `app/backoffice/(app)/whatsapp/` (`BackofficeWhatsAppStudioContainer`, `BackofficeWhatsAppStudioHook`, `BackofficeWhatsAppStudioService`).
  - **Inbox do time:** `app/[supabaseId]/whatsapp/` (`WhatsAppStudioContainer`, `WhatsAppStudioHook`, `WhatsAppStudioService`, `WhatsAppConversationList`, `WhatsAppChatThread`, `AssignConversationModal`, `LinkLeadModal`, `NewConversationModal`).
  - **Configurações do time:** `app/[supabaseId]/whatsapp/configuracoes/` (`WhatsAppSettingsContainer`).
  - **Sidebar / Badge global:** `hooks/useWhatsAppUnreadCount.ts` e `components/app-sidebar.tsx`.

---

## 2. Banco de dados e segurança (RLS)

As tabelas do WhatsApp Studio no PostgreSQL (Supabase) são:

| Tabela | Propósito |
| --- | --- |
| `backoffice_whatsapp_studio_configs` | Credenciais globais da D-API (`key = 'default'`, `apiKey`, `baseUrl`, `webhookSecret`, `webhookSecretPrevious`). |
| `team_whatsapp_connections` | Conexão única por time (`teamId`, `sessionId = "team-<teamId>"`, `webhookToken`, `status`, `isEnabled`, `phoneNumber`, `qrCode`, `qrCodeImage`). |
| `whatsapp_studio_conversations` | Conversas do time (`contactPhone`, `leadId`, `sdrProfileId`, `closerProfileId`, `lastMessagePreview`, `unreadCount`). |
| `whatsapp_studio_messages` | Mensagens (`direction`, `type`, `content`, `mediaUrl`, `status`, `externalMessageId`). |

Todas possuem **Row Level Security (RLS) habilitado** (migration `supabase/migrations/20261214194903_enable_rls_whatsapp_studio_tables.sql`) sem políticas públicas para `anon`/`authenticated`: todo acesso ocorre exclusivamente via backend autenticado (Prisma).

---

## 3. Credenciais da D-API no Backoffice

Configuradas em `/backoffice/whatsapp` (`BackofficeWhatsAppStudioContainer.tsx` + `BackofficeWhatsAppStudioConfigUseCase.ts`):

1. **Token da D-API (`apiKey`):**
   - Deve ser a **Chave da conta** do painel da D-API (**Integrações → Chaves de API → Chave da conta** ou **Minha Conta → Perfil → Chave de API**).
   - Enviado no header `Authorization: <API_KEY>` em todas as chamadas REST para `https://api.d-api.cloud`.
   - **Bloqueio de `pk_live_`:** chaves com prefixo `pk_live_...` são *Publishable Keys* usadas apenas pelo SDK frontend `d-api-sdk/connect` (API Oficial SaaS) e retornam `401 Invalid API key` na API REST. Tanto o formulário quanto `BackofficeWhatsAppStudioConfigUseCase.updateConfig` rejeitam `pk_live_...`.
   - Se não houver registro no banco, o `DApiWhatsAppProvider` usa `process.env.DAPI_API_KEY` e `process.env.DAPI_BASE_URL` como fallback.

2. **Segredo dos webhooks HMAC (`webhookSecret` e `webhookSecretPrevious`):**
   - Obtido no painel da D-API em **Integrações → Webhooks → Segurança dos webhooks das conexões → Assinar os webhooks (HMAC)** (começa com `whsec_...`).
   - Ao salvar um novo segredo diferente do atual, o valor anterior vai automaticamente para `webhookSecretPrevious` (rotação sem downtime), permitindo aceitar os dois segredos durante a transição até clicar em **Encerrar rotação** (`clearPreviousWebhookSecret: true`).
   - Se nenhum segredo estiver configurado (nem no Backoffice nem em `DAPI_WEBHOOK_SECRET`), `isValidDApiWebhookSignature` permite webhooks sem assinatura; se houver segredo configurado, toda requisição sem `X-DAPI-Signature` válido retorna `401`.

---

## 4. Fluxo de conexão e QR Code

```mermaid
sequenceDiagram
  participant UI as Configurações (/whatsapp/configuracoes)
  participant UC as WhatsAppStudioConnectionUseCase
  participant DApi as D-API (api.d-api.cloud)
  participant WH as POST /api/webhooks/whatsapp/dapi/[token]

  UI->>UC: POST .../connection/connect
  UC->>DApi: POST /api/v1/sessions (sessionId, connectionMode="qr", webhookUrl, webhookConfig)
  Note over UC,DApi: Se retornar 409 (sessão já existe), sincroniza POST /sessions/{id}/webhook-config
  UC->>DApi: GET /api/v1/sessions/{sessionId}/qr
  DApi-->>UC: qrCode + qrCodeImage (ou 404 enquanto gera)
  loop Polling a cada 4s enquanto status === "connecting"
    UI->>UC: GET .../connection
    UC->>DApi: GET /api/v1/sessions/{sessionId}/qr (e fallback GET /sessions/{id})
    DApi-->>UC: QR atualizado ou status "connected"
  end
  DApi->>WH: connection.qrcode / connection.status ("connected")
  WH->>UC: Atualiza status, phoneNumber e limpa QR no banco
```

- Caso o webhook `connection.status` atrase após a leitura do QR Code, o próprio polling de `getConnection` consulta `GET /api/v1/sessions/{sessionId}` como fallback e promove o status no banco para `connected` automaticamente, sem exigir F5.

---

## 5. Recebimento, envio, atribuição e notificações

1. **Webhooks (`ProcessDApiWebhookUseCase`):**
   - Valida `X-DAPI-Signature` com HMAC-SHA256 sobre o **raw body** (`request.text()`).
   - Valida `webhookToken` na tabela `team_whatsapp_connections` e confere `payload.sessionId === connection.sessionId`.
   - Processa:
     - `connection.qrcode`: atualiza `qrCode` e `qrCodeImage`.
     - `connection.status`: atualiza `status` (`connected`, `disconnected`, `logged_out`, `qrcode_timeout`), `phoneNumber` e `displayName`.
     - `messages.received` / `messages.sent`: ignora grupos (`is_group === true`), faz upsert da conversa (`teamId + contactPhone`), tenta vincular automaticamente a um Lead único pelo telefone, grava a mensagem de forma idempotente (`insertMessageIdempotent`), incrementa `unreadCount` quando `inbound` e enfileira mídia recebida em `whatsapp-studio-media-archive` (`ArchiveInboundMediaUseCase`).
     - `message.delivered` / `message.read`: atualiza o status da mensagem por `externalMessageId`.
2. **Atribuição de SDR e Closer (`AssignConversationModal` + `WhatsAppStudioService.listTeamOperators`):**
   - Busca os membros em `GET /api/v1/teams/[teamId]/members`, filtrando `role === "operator"` (regra validada em `AssignConversationUseCase` via `isTeamOperator`).
   - Operadores visualizam apenas conversas sem dono ou atribuídas a si; `master`, `manager` e `backoffice` visualizam todas as conversas do time.
3. **Atualização em tela e notificações visuais:**
   - Na tela do WhatsApp Studio (`WhatsAppStudioHook.ts`), quando a conexão está ativa (`status === "connected"`), a lista de conversas sincroniza a cada 8s e a conversa aberta a cada 5s.
   - Novas mensagens não lidas disparam `toast.info` com remetente/prévia e o evento `whatsapp-studio:unread-changed`, mantendo sincronizado o badge de não lidas na sidebar (`useWhatsAppUnreadCount.ts`), que também exibe toast quando novas mensagens chegam enquanto o usuário está em outras telas do Corretor Studio.
