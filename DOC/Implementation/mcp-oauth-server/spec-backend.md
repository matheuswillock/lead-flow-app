# SPEC Backend — `Corretor Studio MCP` e `Backoffice Studio MCP`

Documentação relacionada: [01-feature.md](./01-feature.md), [spec-frontend.md](./spec-frontend.md), [03-backend.md](./03-backend.md), [04-progresso.md](./04-progresso.md) e [05-decisoes.md](./05-decisoes.md).

## Cobertura funcional

| Capacidade | MCP | Estado | Referência alvo |
| --- | --- | --- | --- |
| OAuth 2.1 (`/.well-known/*`, `/api/oauth/mcp/*`) + `getMcpAccess` | `Corretor Studio MCP` | Não iniciado | `lib/mcp/auth/*`, `app/api/oauth/mcp/*` |
| Servidor MCP (`POST /api/mcp`) + tools `studio_*` (CRM, Calendário, Simulador) | `Corretor Studio MCP` | Não iniciado | `app/api/mcp/route.ts`, `lib/mcp/tools/studio/*` |
| Gestão de grants (`GET/DELETE /api/v1/integrations/mcp`) + feature `studio-mcp` | `Corretor Studio MCP` | Não iniciado | `app/api/v1/integrations/mcp/route.ts`, `lib/features/feature-slugs.ts` |
| OAuth 2.1 Backoffice (`/api/oauth/backoffice-mcp/*`) + `getBackofficeMcpAccess` | `Backoffice Studio MCP` | Não iniciado | `lib/mcp/backoffice/auth/*`, `app/api/oauth/backoffice-mcp/*` |
| Servidor MCP Backoffice (`POST /api/backoffice/mcp`) + catálogo completo `backoffice_*` | `Backoffice Studio MCP` | Não iniciado | `app/api/backoffice/mcp/route.ts`, `lib/mcp/tools/backoffice/*` |
| Gestão de grants Backoffice (`GET/DELETE /api/v1/backoffice/integrations/mcp`) | `Backoffice Studio MCP` | Não iniciado | `app/api/v1/backoffice/integrations/mcp/route.ts` |
| Bypass de sessão no proxy para ambos os fluxos MCP/OAuth | Ambos | Não iniciado | `proxy.ts`, `lib/proxy/route-access.ts` |

## Regras de negócio

- **R1 — Separação absoluta entre os dois MCPs:**
  - `Corretor Studio MCP` opera no escopo de **um time** (`team_id` + `profile_id` fixados no JWT) e expõe apenas tools `studio_*`.
  - `Backoffice Studio MCP` opera no escopo **exclusivo de usuários `backoffice`** (`isBackofficeRole(profile.role)`), nunca aparece para usuários `master`, `manager` ou `operator`, e expõe apenas tools `backoffice_*`.
- **R2 — Controle de acesso no `Corretor Studio MCP` por nível (`UserRole`), não por função:**
  - `master` e `manager`: acesso completo às tools do time (`leads:read`, `leads:write`, `meetings:read`, `meetings:write`, `simulator:read`).
  - `operator`: acesso restrito ao seu escopo dentro do time conforme `teamAccess.ts`; não depende de `UserFunction` (`SDR`/`CLOSER`).
- **R3 — Controle de acesso no `Backoffice Studio MCP`:**
  - Toda etapa (consentimento, emissão de token e cada `tools/call`) deve validar `isBackofficeRole(profile.role)` e grant ativo em `BackofficeMcpOAuthGrant` (`revokedAt === null`). Falha fecha com `403`.
- **R4 — Feature slug do `Corretor Studio MCP`:**
  - Registrar `STUDIO_MCP: "studio-mcp"` em `lib/features/feature-slugs.ts` com `parentSlug: "integration"` (`FEATURE_SLUGS.CONFIGURATION`) e `accessMode: PUBLIC` na migration de seed.
  - O `Backoffice Studio MCP` **não** usa feature pública do produto; é restrito à camada de backoffice.
- **R5 — Assinatura e billing (`Corretor Studio MCP`):** `getMcpAccess` valida membership ativa, grant não revogado, `isAccountSubscriptionActive` e `isTeamWriteBlockedByBilling`.
- **R6 — Arquitetura canônica (`agents.md`):** nenhum handler MCP acessa Prisma diretamente; todos delegam aos UseCases e Services existentes.

## Contratos HTTP

| Método | Path | MCP | Propósito |
| --- | --- | --- | --- |
| `GET` | `/.well-known/oauth-protected-resource` | `Corretor Studio MCP` | Metadata do resource server `/api/mcp` |
| `GET` | `/.well-known/oauth-authorization-server` | `Corretor Studio MCP` | Metadata OAuth 2.1 do produto |
| `POST/GET/POST` | `/api/oauth/mcp/{register,authorize,token}` | `Corretor Studio MCP` | DCR, PKCE S256 com parâmetro `resource` (RFC 8707) persistido no código/grant e emissão/refresh de JWT com `aud` vinculado ao `resource` |
| `POST` | `/api/mcp` | `Corretor Studio MCP` | Endpoint Streamable HTTP stateless (`maxDuration = 60`) |
| `GET/DELETE` | `/api/v1/integrations/mcp` | `Corretor Studio MCP` | Lista e revoga grants do time (auth `getTeamAccess`) |
| `GET` | `/.well-known/oauth-protected-resource/api/backoffice/mcp` | `Backoffice Studio MCP` | Metadata do resource server `/api/backoffice/mcp` |
| `GET` | `/.well-known/oauth-authorization-server/api/oauth/backoffice-mcp` | `Backoffice Studio MCP` | Metadata OAuth 2.1 exclusiva do Backoffice |
| `POST/GET/POST` | `/api/oauth/backoffice-mcp/{register,authorize,token}` | `Backoffice Studio MCP` | DCR, PKCE S256 e emissão/refresh de JWT Backoffice |
| `POST` | `/api/backoffice/mcp` | `Backoffice Studio MCP` | Endpoint Streamable HTTP stateless Backoffice (`maxDuration = 60`) |
| `GET/DELETE` | `/api/v1/backoffice/integrations/mcp` | `Backoffice Studio MCP` | Lista e revoga grants do Backoffice (auth `requireBackofficeAccess`) |

---

## Catálogo de tools — `Corretor Studio MCP` (`studio_*`)

| Tool | Tipo | Escopo | Origem no backend |
| --- | --- | --- | --- |
| `studio_list_my_teams` | Leitura (`readOnlyHint: true`) | Autenticado | Contexto do JWT + `Team` |
| `studio_create_lead` | Escrita | `leads:write` | `LeadUseCase` |
| `studio_get_lead` | Leitura (`readOnlyHint: true`) | `leads:read` | `LeadUseCase` (status e dados do lead) |
| `studio_list_leads` | Leitura (`readOnlyHint: true`) | `leads:read` | `LeadUseCase` / `getCachedTeamLeads` |
| `studio_update_lead` | Escrita (nome, e-mail, telefone) | `leads:write` | `LeadUseCase.updateLead` (após checar o time do lead) |
| `studio_delete_lead` | Escrita destrutiva (`destructiveHint: true`) | `leads:write` | `LeadUseCase.deleteLead` (após `hasLeadActivityAccess` + `AuthorizeLeadAccessUseCase`, como a rota REST; `deleteLead` não checa time nem função). Exige `confirmLeadCode` = `leadCode` do lead; grava `AuditLog` (`entityType: LEAD`, `action: DELETE`, snapshot mínimo sem e-mail/telefone, `metadata`: `grantId`, `clientId`, `reason`, `outcome`) **antes** de excluir (falha fechada) e outra entrada com `outcome: failed` se a exclusão falhar |
| `studio_list_available_slots` | Leitura (`readOnlyHint: true`) | `meetings:read` | `TeamScheduleSettingsUseCase` / `LeadScheduleService` |
| `studio_list_meetings` | Leitura (`readOnlyHint: true`) | `meetings:read` | `LeadScheduleUseCase` / `LeadsSchedule` |
| `studio_schedule_meeting` | Escrita | `meetings:write` | `LeadScheduleUseCase` / `LeadScheduleService` |
| `studio_update_meeting` | Escrita | `meetings:write` | `LeadScheduleService` |
| `studio_cancel_meeting` | Escrita | `meetings:write` | `LeadScheduleService` |
| `studio_simulate_plans` | Leitura (`readOnlyHint: true`) | `simulator:read` | `PlanSimulatorUseCase.simulate` |
| `studio_search_plan_providers` | Leitura (`readOnlyHint: true`) | `simulator:read` | `PlanSimulatorUseCase.searchProviders` |
| `studio_get_plan_table_detail` | Leitura (`readOnlyHint: true`) | `simulator:read` | `PlanSimulatorUseCase.tableDetail` |

---

## Catálogo completo de tools — `Backoffice Studio MCP` (`backoffice_*`)

Cobertura completa dos domínios existentes em `app/api/useCases/backoffice*` e `app/api/v1/backoffice/*`:

### 1. Clientes, usuários, membros e acesso operacional
| Tool | Tipo | Origem (`app/api/useCases/`) |
| --- | --- | --- |
| `backoffice_list_clients` / `backoffice_get_client` / `backoffice_update_client` | Read / Write | `BackofficeClientUseCase` |
| `backoffice_list_all_users` / `backoffice_list_platform_users` | Read | `BackofficeAllUsersUseCase`, `BackofficePlatformUsersUseCase` |
| `backoffice_manage_user` / `backoffice_update_profile_user_type` | Write | `BackofficeUserUseCase`, `BackofficeProfileUserTypeUseCase` |
| `backoffice_manage_member` / `backoffice_send_member_access_email` | Write | `BackofficeMemberUseCase`, `BackofficeMemberAccessEmailUseCase` |
| `backoffice_get_member_google_scopes` | Read | `GetMemberGoogleScopesUseCase` |
| `backoffice_get_account` / `backoffice_update_account_icon` | Read / Write | `backofficeAccount/`, `backofficeAccountIcon/` |
| `backoffice_manage_operational_access` | Read / Write | `backofficeOperationalAccess/` |
| `backoffice_manage_authorized_sponsors` / `backoffice_approve_sponsor` | Read / Write | `backofficeAuthorizedSponsor/`, `backofficeSponsorAuthorization/` |
| `backoffice_list_deletion_requests` / `backoffice_process_deletion_request` | Read / Write (`destructiveHint: true`) | `backofficeDeletion/` |
| `backoffice_list_anatemas` / `backoffice_manage_anatema` | Read / Write | `BackofficeAnathemasUseCase` |

### 2. Assinaturas, cobranças, pagamentos, adesões e provedores
| Tool | Tipo | Origem (`app/api/useCases/`) |
| --- | --- | --- |
| `backoffice_list_subscriptions` / `backoffice_get_subscription_panel` | Read | `BackofficeSubscriptionsPanelUseCase` |
| `backoffice_manage_subscription_change_order` | Read / Write | `BackofficeSubscriptionChangeOrderUseCase` |
| `backoffice_list_payments` / `backoffice_get_payment` | Read | `BackofficePaymentUseCase` |
| `backoffice_mark_payment_paid_externally` / `backoffice_mark_invoice_paid_externally` | Write | `markBackofficePaymentExternally`, `markInvoicePaidExternally`, `markLinkedPaymentExternally` |
| `backoffice_reconcile_incremental_billing` | Write | `BackofficeIncrementalBillingCoordinator` |
| `backoffice_list_adhesions` / `backoffice_manage_adhesion` | Read / Write | `backofficeAdhesion/` |
| `backoffice_manage_payment_providers` | Read / Write | `app/api/v1/backoffice/payment-provider*/` |

### 3. Produtos, features, planos de saúde e precificação
| Tool | Tipo | Origem (`app/api/useCases/`) |
| --- | --- | --- |
| `backoffice_list_products` / `backoffice_manage_product` | Read / Write | `backofficeProduct/` |
| `backoffice_list_features` / `backoffice_manage_feature_grant` | Read / Write | `backofficeFeature/` |
| `backoffice_list_health_plans` / `backoffice_manage_health_plan` | Read / Write | `backofficeHealthPlan/` |
| `backoffice_manage_pricing` | Read / Write | `app/api/v1/backoffice/pricing/` |

### 4. CRM Backoffice, leads, extração, regras de transição e agenda
| Tool | Tipo | Origem (`app/api/useCases/`) |
| --- | --- | --- |
| `backoffice_list_leads` / `backoffice_manage_lead` / `backoffice_manage_lead_offer` | Read / Write | `backofficeLead/`, `backofficeLeadOffer/` |
| `backoffice_create_lead_quick_entry` / `backoffice_create_demo_lead` | Write | `backofficeLeadQuickEntry/`, `backofficeDemoLead/` |
| `backoffice_list_lead_extractions` / `backoffice_run_lead_extraction` | Read / Write | `backofficeLeadExtraction/` |
| `backoffice_manage_lead_status_transition_rules` / `backoffice_manage_lead_status_transition_gates` | Read / Write | `backofficeLeadStatusTransitionRule/`, `backofficeLeadStatusTransitionGate/` |
| `backoffice_manage_crm_status_transition_rules` / `backoffice_manage_crm_status_transition_gates` | Read / Write | `backofficeCrmLeadStatusTransitionRule/`, `backofficeCrmLeadStatusTransitionGate/` |
| `backoffice_list_calendar_availability` / `backoffice_manage_calendar_availability` | Read / Write | `backofficeCalendarAvailability/` |
| `backoffice_list_lead_schedules` / `backoffice_manage_lead_schedule` | Read / Write | `backofficeLeadSchedule/` |
| `backoffice_manage_schedule_share` | Read / Write | `backofficeScheduleShare/` |

### 5. Formulários públicos, templates e contratos
| Tool | Tipo | Origem (`app/api/useCases/`) |
| --- | --- | --- |
| `backoffice_manage_public_lead_forms` / `backoffice_manage_studio_public_forms` | Read / Write | `backofficePublicLeadForm/`, `backofficeStudioPublicForms/` |
| `backoffice_manage_public_form_templates` | Read / Write | `backofficePublicFormTemplates/` |
| `backoffice_list_contracts` / `backoffice_manage_contract_version` | Read / Write | `backofficeContract/` |

### 6. E-mail marketing, saúde de envio, WhatsApp, Studio Bot, Bethânia e notificadores
| Tool | Tipo | Origem (`app/api/useCases/`) |
| --- | --- | --- |
| `backoffice_list_email_campaigns` / `backoffice_manage_email_campaign` | Read / Write | `backofficeEmailCampaign/` |
| `backoffice_manage_email_templates` / `backoffice_manage_studio_email` | Read / Write | `backofficeEmailTemplates/`, `backofficeStudioEmail/` |
| `backoffice_manage_email_contacts` / `backoffice_import_email_contacts` | Read / Write | `backofficeEmailContactList/`, `backofficeEmailContactImport/` |
| `backoffice_dispatch_email` / `backoffice_get_email_analytics` | Write / Read | `backofficeEmailDispatch/`, `backofficeEmailAnalytics/` |
| `backoffice_manage_team_email_limit_grants` / `backoffice_get_team_sending_health` | Read / Write | `backofficeTeamEmailLimitGrant/`, `backofficeTeamSendingHealth/` |
| `backoffice_get_campaign_analytics` | Read | `backofficeCampaignAnalytics/` |
| `backoffice_manage_whatsapp` / `backoffice_manage_meta_webhook` | Read / Write | `backofficeWhatsApp/`, `backofficeMetaWebhook/` |
| `backoffice_manage_studio_bot` / `backoffice_manage_bot_ai` | Read / Write | `backofficeBot/`, `backofficeBotAi/` |
| `backoffice_manage_bethania` / `backoffice_manage_event_notifier` | Read / Write | `backofficeBethania/`, `backofficeEventNotifier/` |

### 7. Radar, backups e execuções de cron
| Tool | Tipo | Origem (`app/api/useCases/`) |
| --- | --- | --- |
| `backoffice_get_radar_engagement` / `backoffice_get_radar_outbox_throughput` | Read | `backofficeRadarEngagement/`, `backofficeRadarOutboxThroughput/` |
| `backoffice_list_database_backups` / `backoffice_trigger_database_backup` | Read / Write | `backofficeDatabaseBackup/` |
| `backoffice_list_cron_executions` / `backoffice_trigger_cron` | Read / Write | `backofficeCronExecution/`, `app/api/v1/backoffice/cron/` |

---

## Dados

### Novos models Prisma

- `McpOAuthClient` (`@@map("corretor_studio_mcp_oauth_clients")`): `id`, `clientId` (unique), `clientSecret?`, `name`, `targetAudience` (`"studio"` | `"backoffice"`), `redirectUris[]`, `createdAt`, `updatedAt`.
- `TeamMcpOAuthGrant` (`@@map("corretor_studio_team_mcp_oauth_grants")`): `id`, `teamId`, `profileId`, `clientId`, `resource?`, `scopes[]`, `refreshTokenHash?`, `revokedAt?`, `lastUsedAt?`, `createdAt`, `updatedAt`.
- `BackofficeMcpOAuthGrant` (`@@map("corretor_studio_backoffice_mcp_oauth_grants")`): `id`, `profileId`, `clientId`, `resource?`, `scopes[]`, `refreshTokenHash?`, `revokedAt?`, `lastUsedAt?`, `createdAt`, `updatedAt` (unique `[profileId, clientId]`).
- `McpOAuthAuthorizationCode` (`@@map("corretor_studio_mcp_oauth_codes")`): `id`, `codeHash` (unique), `targetAudience`, `clientId`, `profileId`, `teamId?`, `redirectUri`, `resource?`, `codeChallenge`, `scopes[]`, `expiresAt`, `consumedAt?`, `createdAt`.

### Variáveis de ambiente

Registrar em `lib/env/catalog.ts`, `.env.example` e `.env.test.example`:
- `MCP_OAUTH_JWT_SECRET`
- `MCP_OAUTH_ISSUER`

## Testes exigidos

| Teste | Escopo | Estado |
| --- | --- | --- |
| Unit: `getMcpAccess` e `getBackofficeMcpAccess` | JWT, grant revogado, `UserRole` (`master`/`manager`/`operator`), bloqueio `403` para não-backoffice no MCP de Backoffice | Não iniciado |
| Unit: tools `studio_*` e `backoffice_*` | Isolamento cross-team (`404`), paginação e delegação a UseCases/Services | Não iniciado |
| Integration: OAuth 2.1 PKCE + DCR (ambos os fluxos) | `register -> authorize -> consent -> token -> /api/mcp` e `/api/backoffice/mcp` | Não iniciado |
| Contrato MCP | `tools/list` e `tools/call` via MCP Inspector | Não iniciado |
