/**
 * Teto de duração por cron, usado pelo watchdog de execuções órfãs.
 *
 * O kill de plataforma (timeout, OOM, deploy) não passa pelo `catch` do
 * `withCronAudit`: a linha fica `running` para sempre. O watchdog marca essas
 * execuções como `failed`, mas o teto precisa ser **por cronKey** — há crons
 * legitimamente longos (`database-backup` ~5min, `radar-sync-email-contacts`
 * p95 104s) que um teto global marcaria como órfãos por engano.
 *
 * Cada entrada é o `maxDuration` (em segundos) declarado na rota do cron.
 * Quando a rota não declara, vale o default da plataforma.
 */

/** Default de duração das Vercel Functions quando a rota não declara `maxDuration`. */
export const VERCEL_DEFAULT_MAX_DURATION_SECONDS = 300

/** Multiplicador aplicado ao `maxDuration` para chegar ao teto de "está órfã". */
export const STALE_THRESHOLD_MULTIPLIER = 2

/**
 * Teto para `cronKey` desconhecido (cron removido do `vercel.json` cujas linhas
 * antigas continuam na tabela). Generoso, mas abaixo da invariante de 1h.
 */
export const UNKNOWN_CRON_MAX_DURATION_SECONDS = 900

/**
 * Rotas de cron **vivas, porém sem agendamento** no `vercel.json`: continuam
 * expostas e são disparadas sob demanda (operador, script, painel), gravando
 * normalmente em `backoffice_cron_executions` via `withCronAudit`.
 *
 * Elas precisam de teto próprio em `CRON_MAX_DURATION_SECONDS` como qualquer
 * cron agendado — um disparo manual morto pela plataforma trava em `running`
 * exatamente do mesmo jeito. Sem a entrada, o watchdog cairia no teto de
 * desconhecido (`UNKNOWN_CRON_MAX_DURATION_SECONDS`, 3× mais folgado) e
 * demoraria muito mais para marcar a falha e alertar no Slack.
 *
 * Por isso o teste de chave órfã **não** pode assumir que "ausente do
 * `vercel.json` ⇒ rota removida": ele consulta este conjunto antes de acusar.
 * Só entra aqui cronKey cuja rota ainda existe no repositório. Quando a rota
 * for de fato removida, tire a chave daqui **e** do mapa de tetos.
 *
 * - `database-backup`: agendamento diário removido em 2026-09-21 (o snapshot
 *   completo consumia ~60% da quota mensal de egress do Supabase). A rota
 *   `/api/v1/backoffice/cron/database-backup` segue disponível para disparo
 *   manual, que hoje é a DR externa do projeto.
 * - `asaas-card-reauthorization-reminder` e `asaas-due-date-cutover`: agendamento
 *   removido em 2026-11-27 porque o provider ativo do backoffice é o AbacatePay
 *   e a migração entre contas Asaas não deve mais notificar clientes. As rotas
 *   seguem disponíveis para disparo manual.
 */
export const MANUALLY_TRIGGERED_CRON_KEYS: ReadonlySet<string> = new Set([
  "database-backup",
  "payment-provider-maintenance",
  "asaas-card-reauthorization-reminder",
  "asaas-due-date-cutover",
])

/**
 * `maxDuration` declarado por cada cron do `vercel.json`, indexado pelo
 * `cronKey` que a rota passa ao `withCronAudit`.
 *
 * Mantido em sincronia com as rotas por `cronStaleThresholds.test.ts`, que
 * falha quando um cron novo entra no `vercel.json` sem teto aqui — e também
 * quando sobra teto para cronKey que não é cron agendado nem rota de disparo
 * manual (`MANUALLY_TRIGGERED_CRON_KEYS`).
 */
export const CRON_MAX_DURATION_SECONDS: Readonly<Record<string, number>> = {
  // A rota não declara `maxDuration` (mesmo caso de member-pro-expiration),
  // então vale o default da plataforma — 30 — Migração de Conta (execução)
  // E7/X3. Reconcilia banco × 2 contas Asaas + varre o ledger, diariamente.
  "asaas-dual-account-reconciliation": VERCEL_DEFAULT_MAX_DURATION_SECONDS,
  "asaas-card-reauthorization-reminder": VERCEL_DEFAULT_MAX_DURATION_SECONDS,
  "asaas-due-date-cutover": VERCEL_DEFAULT_MAX_DURATION_SECONDS,
  "asaas-webhook-retry": 60,
  "subscription-overdue-transition": VERCEL_DEFAULT_MAX_DURATION_SECONDS,
  // Corte diário das cobranças de adesão vencidas no provider de origem.
  "adhesion-ledger-cutover": VERCEL_DEFAULT_MAX_DURATION_SECONDS,
  // Repasse da carteira antiga no vencimento: lote paginado com chamadas ao provedor antigo.
  "legacy-recurrence-cutover": VERCEL_DEFAULT_MAX_DURATION_SECONDS,
  "backoffice-email-import": 60,
  "backoffice-event-notifier": VERCEL_DEFAULT_MAX_DURATION_SECONDS,
  "database-backup": 300,
  "dialer-daily-snapshot": 60,
  "dispatch-email-campaigns": 60,
  "dispatch-scheduled": 60,
  "document-request-reminders": VERCEL_DEFAULT_MAX_DURATION_SECONDS,
  "email-campaign-counters-reconcile": 60,
  "email-form-domain-status-reconcile": 300,
  "email-import": 60,
  "email-orphan-events-drain": 300,
  "email-resend-domain-status-reconcile": 300,
  "email-resend-webhook-retry": 60,
  "email-sending-health": 60,
  "email-stale-queued-logs-expire": 60,
  "engagement-backfill": 300,
  "evaluate-idle": VERCEL_DEFAULT_MAX_DURATION_SECONDS,
  "follow-up-reminders": VERCEL_DEFAULT_MAX_DURATION_SECONDS,
  "lead-deletion-alerts": VERCEL_DEFAULT_MAX_DURATION_SECONDS,
  "lead-status-batch": 60,
  "mark-stale-cron-executions": 60,
  "meeting-follow-up": VERCEL_DEFAULT_MAX_DURATION_SECONDS,
  "meeting-reminders": VERCEL_DEFAULT_MAX_DURATION_SECONDS,
  "member-pro-expiration": VERCEL_DEFAULT_MAX_DURATION_SECONDS,
  "overdue-reminder": VERCEL_DEFAULT_MAX_DURATION_SECONDS,
  "payment-provider-maintenance": 60,
  "plan-renewal-reminders": VERCEL_DEFAULT_MAX_DURATION_SECONDS,
  "provision-live-campaign": VERCEL_DEFAULT_MAX_DURATION_SECONDS,
  "purge-deleted-leads": VERCEL_DEFAULT_MAX_DURATION_SECONDS,
  "public-forms-mark-abandoned-sessions": 60,
  "public-forms-queue-event-failures-retry": 60,
  "public-forms-submission-dispatch": 60,
  "public-schedule-rsvp-outbox": 60,
  "queue-processing-failures-retry": 60,
  "radar-import": 60,
  "radar-sync-email-contacts": 300,
  "reset-credits": 60,
  "studio-bot-ai-rollup": VERCEL_DEFAULT_MAX_DURATION_SECONDS,
  "studio-bot-outbox": VERCEL_DEFAULT_MAX_DURATION_SECONDS,
  "studio-domain-dns-reconcile": 300,
  "task-overdue": VERCEL_DEFAULT_MAX_DURATION_SECONDS,
  // Gera o ZIP das informações do time (lê tudo em lotes) e exclui o time; declara `maxDuration = 300`.
  "team-deletion-exports": 300,
  "webhook-outbox": VERCEL_DEFAULT_MAX_DURATION_SECONDS,
  // Declara `maxDuration = 60` na rota (SPEC 11, A-E4): cada evento pode criar reunião no Google.
  "webhook-inbound-events-retry": 60,
  "team-meeting-slot-reservations-reconcile": 60,
}

/** Teto, em milissegundos, além do qual uma execução `running` é considerada órfã. */
export function resolveStaleThresholdMs(cronKey: string): number {
  const maxDurationSeconds = CRON_MAX_DURATION_SECONDS[cronKey] ?? UNKNOWN_CRON_MAX_DURATION_SECONDS
  return maxDurationSeconds * STALE_THRESHOLD_MULTIPLIER * 1000
}

/**
 * Menor teto entre todos os crons conhecidos. Serve de piso para a busca de
 * candidatos: nada mais novo que isso pode estar órfão em nenhum cronKey.
 */
export function resolveMinimumStaleThresholdMs(): number {
  const thresholds = Object.keys(CRON_MAX_DURATION_SECONDS).map(resolveStaleThresholdMs)
  return Math.min(...thresholds)
}
