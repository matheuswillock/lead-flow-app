import type { LeadAuditContext, LeadAuditSource } from "@/lib/leads/lead-audit-context";

/**
 * Origem de uma escrita de lead. Sem `actorProfileId`, o autor é o perfil autenticado que o caso de uso
 * já resolveu. Quem não tem usuário autenticado (formulário público, webhook, automação, cron, script)
 * informa `actorProfileId: null`: nunca se presume o master do time como autor.
 */
export type LeadWriteOrigin = { source: LeadAuditSource; actorProfileId?: string | null };

export function leadAuditFor(origin: LeadWriteOrigin | undefined, authenticatedProfileId: string): LeadAuditContext {
  const actorProfileId = origin?.actorProfileId !== undefined ? origin.actorProfileId : authenticatedProfileId;
  return { actorProfileId, source: origin?.source ?? "app" };
}
