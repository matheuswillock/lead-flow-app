import type { Prisma } from "@prisma/client"
import { prisma } from "@/app/api/infra/data/prisma"

export type LeadAuditSource =
  | "app"
  | "mcp"
  | "backoffice"
  | "automation"
  | "webhook"
  | "public_form"
  | "import"
  | "radar"
  | "whatsapp"
  | "bot"
  | "cron"
  | "script"

export type LeadAuditContext = {
  /** Nulo quando ninguém autenticado causou a mudança: nunca preencher com um autor presumido. */
  actorProfileId: string | null
  source: LeadAuditSource
  requestId?: string | null
  event?: "MERGE"
  metadata?: Record<string, unknown>
}

/**
 * Informa ao trigger de auditoria quem está mudando o lead. Vale só até o fim da transação `tx`,
 * então não vaza para outra requisição que reutilize a mesma conexão do pool.
 */
export async function setLeadAuditContext(
  tx: Prisma.TransactionClient,
  context: LeadAuditContext,
): Promise<void> {
  const metadata = context.metadata ? JSON.stringify(context.metadata) : ""

  await tx.$queryRaw`
    SELECT
      set_config('app.actor_profile_id', ${context.actorProfileId ?? ""}, true),
      set_config('app.audit_source', ${context.source}, true),
      set_config('app.request_id', ${context.requestId ?? ""}, true),
      set_config('app.audit_event', ${context.event ?? ""}, true),
      set_config('app.audit_metadata', ${metadata}, true)
  `
}

/**
 * Abre uma transação já com o autor definido e executa `run` dentro dela.
 * `options` é opcional: sem ele, valem os padrões do Prisma. Escritas em massa usam 30 s / 10 s.
 */
export async function withLeadAuditContext<T>(
  context: LeadAuditContext,
  run: (tx: Prisma.TransactionClient) => Promise<T>,
  options?: { timeout?: number; maxWait?: number },
): Promise<T> {
  return prisma.$transaction(async (tx) => {
    await setLeadAuditContext(tx, context)
    return run(tx)
  }, options)
}
