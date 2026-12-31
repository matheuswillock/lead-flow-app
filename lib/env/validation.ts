import { z } from 'zod';

/**
 * Environment Variable Validation Schema
 * 
 * Defines all required environment variables with their expected formats.
 * Provides clear error messages when variables are missing or incorrectly formatted.
 */

// Helper validators
const urlSchema = z.string().url({
  message: 'Must be a valid URL starting with http:// or https://',
});

const nonEmptyString = z.string().min(1, {
  message: 'Cannot be empty',
});

const emailSchema = z.string().email({
  message: 'Must be a valid email address',
});

const hexKeySchema = z
  .string()
  .length(64, {
    message: 'Must be exactly 64 hex characters (32 bytes). Generate with: openssl rand -hex 32',
  })
  .regex(/^[0-9a-f]{64}$/i, {
    message: 'Must contain only hexadecimal characters (0-9, a-f)',
  });

const postgresUrlSchema = z
  .string()
  .startsWith('postgresql://', {
    message: 'Must be a valid PostgreSQL connection string starting with postgresql://',
  });

const asaasApiKeySchema = z
  .string()
  .startsWith('aact_', {
    message: 'Must start with "aact_" (Asaas API key format)',
  })
  .min(10, {
    message: 'Must be at least 10 characters long',
  });

const asaasEnvSchema = z.enum(['sandbox', 'production'], {
  error: 'Must be either "sandbox" or "production"',
});

const booleanStringSchema = z
  .string()
  .refine((val) => val === 'true' || val === 'false', {
    message: 'Must be either "true" or "false"',
  })
  .transform((val) => val === 'true');

/**
 * Var opcional que também deve aceitar string vazia como "ausente" — não só
 * `undefined`. Zod's `.optional()` sozinho só isenta `undefined`; uma var
 * documentada como `KEY=` (vazia) em .env.example/.env.test.example (estado
 * pré-cutover de ASAAS_LEGACY_*, achado de review no PR #1100) ainda cai na
 * validação de formato do schema base e falha. O preprocess normaliza `""`
 * para `undefined` antes do schema rodar.
 */
function optionalWhenBlank<T extends z.ZodTypeAny>(schema: T) {
  return z.preprocess(
    (value) => (value === '' ? undefined : value),
    schema.optional()
  );
}

// Main environment variables schema
export const envSchema = z.object({
  // Supabase
  NEXT_PUBLIC_SUPABASE_URL: urlSchema.describe('Supabase project URL'),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: nonEmptyString.describe('Supabase anonymous key'),
  SUPABASE_SERVICE_ROLE_KEY: nonEmptyString.describe('Supabase service role key'),
  SUPABASE_LEAD_ATTACHMENTS_BUCKET: nonEmptyString.describe('Supabase bucket name for lead attachments'),
  SUPABASE_PROFILE_ICONS_BUCKET: nonEmptyString.describe('Supabase bucket name for profile icons'),
  SUPABASE_EMAIL_TEMPLATE_ASSETS_BUCKET: nonEmptyString.describe(
    'Supabase bucket name for email template images (PNG/JPG)'
  ),
  SUPABASE_SUPPORT_ATTACHMENTS_BUCKET: z
    .string()
    .optional()
    .describe('Supabase bucket name for support request image attachments'),
  SUPABASE_PAYMENT_PROOFS_BUCKET: z
    .string()
    .optional()
    .describe('Supabase private bucket name for external payment proofs'),

  // Database PostgreSQL
  SUPABASE_LANDING_PAGE_ASSETS_BUCKET: nonEmptyString
    .default('landing-page-assets')
    .describe('Supabase bucket name for landing page assets'),
  POSTGRES_USER: nonEmptyString.describe('PostgreSQL username'),
  POSTGRES_PASSWORD: nonEmptyString.describe('PostgreSQL password'),
  POSTGRES_HOST: nonEmptyString.describe('PostgreSQL host'),
  POSTGRES_PORT: z
    .string()
    .regex(/^\d+$/, { message: 'Must be a valid port number' })
    .transform(Number)
    .pipe(z.number().min(1).max(65535))
    .describe('PostgreSQL port'),
  POSTGRES_DB: nonEmptyString.describe('PostgreSQL database name'),
  DATABASE_URL: postgresUrlSchema.describe('PostgreSQL connection URL (pooled)'),
  DIRECT_URL: postgresUrlSchema.describe('PostgreSQL direct connection URL'),

  // Resend (Email)
  RESEND_API_KEY: nonEmptyString
    .startsWith('re_', { message: 'Must start with "re_" (Resend API key format)' })
    .describe('Resend API key for email sending'),
  EMAIL_TEST_MODE: booleanStringSchema.describe('Enable email test mode'),
  RESEND_OWNER_EMAIL: emailSchema.describe('Owner email address'),

  // Slack
  SLACK_SUPPORT_WEBHOOK_URL: urlSchema.describe('Slack Incoming Webhook URL for support requests'),
  SLACK_EMAIL_CREDITS_WEBHOOK_URL: urlSchema.optional().describe('Slack Incoming Webhook URL for email credits purchase interest'),
  SLACK_BACKOFFICE_LEADS_WEBHOOK_URL: urlSchema.describe('Slack Incoming Webhook URL for backoffice lead events'),

  // Asaas Payment Gateway (conta "primary" — nova, CNPJ correto; nomes de env
  // atuais mantidos por DA1 de [[10 — Fundações Multi-conta — Backend]])
  ASAAS_API_KEY: asaasApiKeySchema.describe('Asaas API key'),
  // Rebaixado a opcional (E2, m12/H8): git grep do dia (30/08) confirma zero
  // consumidores no código — nenhum call-site lê ASAAS_WALLET_ID. Não sai do
  // schema: §8.1 do plano de migração o mantém como parte do flip atômico do
  // E6 por consistência; removê-lo do Vercel é decisão de ops fora deste PR.
  ASAAS_WALLET_ID: optionalWhenBlank(nonEmptyString).describe('Asaas wallet ID (sem consumidor no código — ver E2 de 10)'),
  ASAAS_WEBHOOK_TOKEN: nonEmptyString.describe('Asaas webhook verification token'),
  ASAAS_ENV: asaasEnvSchema.describe('Asaas environment'),
  ASAAS_URL: urlSchema.describe('Asaas API base URL'),
  ASAAS_URL_sandbox: urlSchema.describe('Asaas sandbox API base URL'),

  // Asaas — conta "legacy" (antiga, somente leitura). Opcionais: pré-cutover
  // elas não existem; `resolveAsaasAccount("legacy")` (lib/asaas/asaas-account.ts)
  // lança em runtime com mensagem clara se forem pedidas sem estarem configuradas.
  ASAAS_LEGACY_API_KEY: optionalWhenBlank(asaasApiKeySchema).describe('Asaas API key da conta legacy (antiga) — opcional pré-cutover'),
  ASAAS_LEGACY_WEBHOOK_TOKEN: optionalWhenBlank(nonEmptyString).describe('Token de webhook da conta legacy — opcional pré-cutover'),

  // Checkouts hospedados Asaas (/c/...) de créditos de e-mail — DA3/E1 de
  // [[40 — Checkout, Adesões e Add-ons — Backend]]: ID pertence à conta onde
  // foi criado, nunca literal de código. ValidarEmailCreditosUseCase não tem
  // fallback quando ausente — troca de conta = troca de env, no mesmo deploy.
  ASAAS_CREDIT_CHECKOUT_ID_25K: optionalWhenBlank(nonEmptyString).describe(
    'ID do checkout hospedado Asaas (/c/...) do plano de créditos 25k'
  ),
  ASAAS_CREDIT_CHECKOUT_ID_50K: optionalWhenBlank(nonEmptyString).describe(
    'ID do checkout hospedado Asaas (/c/...) do plano de créditos 50k'
  ),
  // ASAAS_LEGACY_SANDBOX_API_KEY (par de ASAAS_SANDBOX_API_KEY) não entra
  // neste schema — a chave sandbox atual também não entra; ambas são lidas
  // direto de process.env só pela guarda E2E (e2e/support/asaas.ts), fora
  // da validação de runtime da aplicação.

  // App URLs
  NEXT_PUBLIC_APP_URL: urlSchema.describe('Public app URL'),
  NEXT_PUBLIC_API_URL: z.string().optional().describe('Public API URL (optional)'),
  NEXT_API_BASE_URL: nonEmptyString.describe('API base path'),

  // Sentry
  NEXT_PUBLIC_SENTRY_DSN: urlSchema.describe('Sentry DSN for browser and server SDKs'),
  // Build-time only — provided via .env.sentry-build-plugin; not needed at runtime
  SENTRY_AUTH_TOKEN: nonEmptyString.optional().describe('Sentry auth token for source map upload'),
  // Hardcoded in next.config.ts; kept here for CI/Vercel overrides
  SENTRY_ORG: nonEmptyString.optional().describe('Sentry organization slug'),
  SENTRY_PROJECT: nonEmptyString.optional().describe('Sentry project slug'),
  SENTRY_PUBLIC_KEY: nonEmptyString.optional().describe('Sentry public key (extractable from DSN)'),
  // Vercel-injected integrations — not available in local dev
  SENTRY_OTLP_TRACES_URL: urlSchema.optional().describe('Sentry OTLP traces endpoint'),
  SENTRY_VERCEL_LOG_DRAIN_URL: urlSchema.optional().describe('Sentry Vercel log drain URL'),

  // Encryption keys
  ENCRYPTION_KEY: hexKeySchema.describe('Server-side encryption key'),
  NEXT_PUBLIC_ENCRYPTION_KEY: hexKeySchema.describe('Client-side encryption key'),
  // Assina o link de convite reutilizável (lib/auth/invite-link-token.ts).
  INVITE_LINK_SECRET: z
    .string()
    .min(32, {
      message: 'Must be at least 32 characters (generate with: openssl rand -hex 32)',
    })
    .describe('HMAC secret for the reusable invite link'),
  PASSWORD_RESET_AUDIT_IP_HASH_SECRET: z
    .string()
    .min(1)
    .optional()
    .describe('Optional HMAC secret for password-reset audit IP hashes'),

  // Integrations (Meta / WhatsApp)
  INTEGRATIONS_ENCRYPTION_KEY: nonEmptyString
    .min(32, {
      message: 'Must be at least 32 characters (use 32 bytes key - 64 hex chars or 44 base64 chars)',
    })
    .describe('Encryption key for integrations'),
  META_APP_SECRET: z.string().optional().describe('Meta app secret (optional)'),
  META_ACCESS_TOKEN: z.string().optional().describe('Meta access token (optional)'),
  META_VERIFY_TOKEN: nonEmptyString.describe('Meta webhook verification token'),

  // OpenWA Gateway (whatsapp-web.js)
  OPENWA_API_URL: urlSchema.describe(
    'URL base do OpenWA Gateway na VPS (ex: http://openwa:3333)',
  ),
  OPENWA_API_KEY: nonEmptyString.describe(
    'Chave de autenticação do OpenWA Gateway (header apikey)',
  ),
  OPENWA_WEBHOOK_SECRET: z
    .string()
    .min(32, { message: 'Must be at least 32 characters' })
    .describe(
      'HMAC secret compartilhado com o Gateway para validar inbound webhook',
    ),

  // Google OAuth (Calendar)
  GOOGLE_OAUTH_CLIENT_ID: z.string().optional().describe('Google OAuth client ID (optional)'),
  GOOGLE_OAUTH_CLIENT_SECRET: z.string().optional().describe('Google OAuth client secret (optional)'),

  // Web Push (optional — notifications still work in-app without these)
  WEB_PUSH_VAPID_PUBLIC_KEY: z.string().optional().describe('VAPID public key for Web Push'),
  WEB_PUSH_VAPID_PRIVATE_KEY: z.string().optional().describe('VAPID private key for Web Push'),
  WEB_PUSH_VAPID_SUBJECT: z.string().optional().describe('VAPID subject (mailto: or https:)'),
  NEXT_PUBLIC_WEB_PUSH_VAPID_PUBLIC_KEY: z.string().optional().describe('VAPID public key exposed to client'),

  // Bethânia / N8N (optional — dev local)
  N8N_BASE_URL: urlSchema.optional().describe('N8N base URL'),
  N8N_WEBHOOK_BASE_URL: urlSchema.optional().describe('N8N webhook URL for containers'),
  BACKOFFICE_N8N_OUTBOUND_URL: urlSchema.optional().describe('CS to N8N outbound webhook URL'),
  BACKOFFICE_STUDIO_BOT_WEBHOOK_SECRET: z.string().optional().describe('HMAC secret N8N ↔ CS'),
  BACKOFFICE_STUDIO_BOT_OPS_AGENT_TOKEN: z
    .string()
    .optional()
    .describe('Bearer token do agente studio-bot-ops na VPS'),
  N8N_BETHANIA_INBOUND_PATH: z.string().optional().describe('N8N inbound workflow path'),
  EVO_BETHANIA_INSTANCE: z.string().optional().describe('Evolution instance name for Bethânia'),
  BACKOFFICE_BETHANIA_WHATSAPP_NUMBER: z.string().optional().describe('Bethânia WhatsApp number E.164'),
  SUPABASE_BACKOFFICE_BOT_BUCKET: z.string().optional().describe('Storage bucket for Bethânia avatar'),
  GROQ_API_KEY: z.string().optional().describe('Deprecated alias; prefer BACKOFFICE_GROQ_API_KEY'),
  GROQ_API_BASE_URL: urlSchema.optional().describe('Deprecated alias; prefer BACKOFFICE_BETHANIA_AI_BASE_URL'),
  BACKOFFICE_GROQ_API_KEY: z.string().optional().describe('Groq API key for Bethânia AI'),
  BACKOFFICE_BETHANIA_AI_ENABLED: z.string().optional().describe('Kill switch mirror (DB is source of truth)'),
  BACKOFFICE_BETHANIA_AI_BASE_URL: urlSchema.optional().describe('OpenAI-compatible Groq base URL'),
  BACKOFFICE_BETHANIA_AI_ROLLUP_CRON_SECRET: z.string().optional().describe('Cron secret for AI rollup'),

  // Route masking & action tokens (Network tab obfuscation)
  ACTION_TOKEN_SECRET: z.string().optional().describe('HMAC secret for short-lived action tokens'),
  ACTION_TOKEN_TTL_MINUTES: z
    .string()
    .regex(/^\d+$/, { message: 'Must be a positive integer' })
    .optional()
    .describe('TTL in minutes for action tokens (default: 15)'),

  // MCP OAuth 2.1
  MCP_OAUTH_JWT_SECRET: z.string().optional().describe('HMAC secret for MCP OAuth 2.1 access tokens'),
  MCP_OAUTH_ISSUER: urlSchema.optional().describe('OAuth 2.1 issuer URL for Corretor Studio MCP'),

  // WhatsApp Studio (D-API)
  DAPI_API_KEY: z.string().optional().describe('D-API secret API key for WhatsApp Studio'),
  DAPI_BASE_URL: urlSchema.optional().describe('D-API base URL (default: https://api.d-api.cloud)'),
  DAPI_WEBHOOK_SECRET: z
    .string()
    .optional()
    .describe('Fallback do segredo HMAC (whsec_...) do webhook da D-API; o salvo no Backoffice vence'),
  DAPI_WEBHOOK_SECRET_PREVIOUS: z
    .string()
    .optional()
    .describe('Fallback do segredo HMAC anterior, aceito só durante a rotação; ignorado se houver segredo no Backoffice'),

  // Dialer (discadora agnóstica)
  DIALER_ENABLED: optionalWhenBlank(booleanStringSchema).describe(
    'Kill switch global da discadora (true por padrão; false desativa rapidamente)'
  ),
  DIALER_PROVIDER_ENCRYPTION_KEY: optionalWhenBlank(hexKeySchema).describe(
    'Chave hexadecimal de 64 caracteres (AES-256-GCM) para credenciais da discadora'
  ),
  DIALER_WEBHOOK_SECRET: optionalWhenBlank(nonEmptyString).describe(
    'Fallback de segredo para validação do webhook da discadora na borda'
  ),
  DIALER_BRIDGE_API_TOKEN: optionalWhenBlank(nonEmptyString).describe(
    'Token Bearer compartilhado com a ponte Socket.IO da discadora na VPS'
  ),
  DIALER_RATE_LIMIT_PER_MIN: optionalWhenBlank(
    z.string().regex(/^\d+$/, { message: 'Must be a positive integer' })
  ).describe('Orçamento máximo de requisições por minuto para a discadora (default: 8500)'),
});

// Infer the type from the schema
export type Env = z.infer<typeof envSchema>;

// Critical environment variables that must be present for the app to function
export const CRITICAL_ENV_VARS = [
  'NEXT_PUBLIC_SUPABASE_URL',
  'NEXT_PUBLIC_SUPABASE_ANON_KEY',
  'SUPABASE_SERVICE_ROLE_KEY',
  'DATABASE_URL',
  'DIRECT_URL',
  'ASAAS_API_KEY',
  'ASAAS_WEBHOOK_TOKEN',
  'ENCRYPTION_KEY',
  'NEXT_PUBLIC_APP_URL',
  'NEXT_PUBLIC_SENTRY_DSN',
  'SLACK_BACKOFFICE_LEADS_WEBHOOK_URL',
] as const;

/**
 * Format validation errors for human-readable output
 */
export function formatValidationErrors(errors: z.ZodError): string[] {
  return errors.issues.map((issue) => {
    const path = issue.path.join('.');
    const message = issue.message;
    return `❌ ${path}: ${message}`;
  });
}

/**
 * Check if a variable is critical for app functionality
 */
export function isCriticalEnvVar(varName: string): boolean {
  return CRITICAL_ENV_VARS.includes(varName as never);
}
