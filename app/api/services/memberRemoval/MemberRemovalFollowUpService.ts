import {
  memberRemovalRepository,
} from "@/app/api/infra/data/repositories/memberRemoval/MemberRemovalRepository"
import type {
  IMemberRemovalRepository,
  OrphanNotificationRow,
  ReleasedLead,
} from "@/app/api/infra/data/repositories/memberRemoval/IMemberRemovalRepository"
import { invalidateNotificationsCache } from "@/lib/cache/invalidation"
import type { LeadAuditContext } from "@/lib/leads/lead-audit-context"
import { CLOSED_LEAD_STATUSES } from "@/app/api/shared/leads/closedLeadStatuses"

/** Lead encerrado não precisa de redistribuição: libera o responsável, mas não avisa ninguém. */

export type MemberRemovalFollowUpResult = {
  releasedLeads: number
  notifiedLeads: number
  sessionsRevoked: boolean
  mcpGrantsRevoked: number
}

function buildMessage(lead: ReleasedLead, removedName: string): string {
  return `O lead ${lead.name} ficou sem responsável porque ${removedName} foi removido do time. Redistribua o lead.`
}

/**
 * Depois que um usuário é removido do time (por qualquer caminho): os leads dele ficam sem
 * responsável, master e managers recebem um aviso por lead aberto e a sessão do usuário cai na hora.
 * Cada etapa falha sozinha: o usuário já foi removido e nenhum erro aqui desfaz isso.
 */
export class MemberRemovalFollowUpService {
  constructor(
    private readonly repository: IMemberRemovalRepository = memberRemovalRepository,
    private readonly invalidate: (input: { recipientProfileIds: string[] }) => void = invalidateNotificationsCache,
  ) {}

  async handle(input: {
    teamId: string
    removedProfileId: string
    /** Quem removeu o usuário: vira o autor da liberação dos leads na auditoria. */
    audit: LeadAuditContext
  }): Promise<MemberRemovalFollowUpResult> {
    const { teamId, removedProfileId } = input
    const profile = await this.safely("buscar perfil", () => this.repository.findProfileForRemoval(removedProfileId), null)
    const removedName = profile?.fullName || profile?.email || "Um usuário"

    const released = await this.safely(
      "liberar leads",
      () => this.repository.releaseLeadsOfMember(teamId, removedProfileId, input.audit),
      [] as ReleasedLead[],
    )
    const notifiedLeads = await this.notifyOrphans(teamId, removedProfileId, removedName, released)
    const mcpGrantsRevoked = await this.revokeMcpGrants(teamId, removedProfileId)
    const sessionsRevoked = await this.endAccessIfNoTeamLeft(teamId, removedProfileId, profile?.supabaseId ?? null)

    return { releasedLeads: released.length, notifiedLeads, sessionsRevoked, mcpGrantsRevoked }
  }

  /** Quem saiu do time perde as conexões MCP que davam acesso a ele, mesmo que ainda esteja em outro time. */
  private async revokeMcpGrants(teamId: string, removedProfileId: string): Promise<number> {
    return this.safely(
      "revogar conexões MCP",
      () => this.repository.revokeMcpGrantsOfMember(teamId, removedProfileId),
      0,
    )
  }

  /**
   * O time inteiro foi excluído (leads e vínculos já foram apagados com ele): cada membro que ficou sem
   * nenhum time perde a sessão; quem tem outro time continua e passa a usar o outro.
   */
  async handleTeamDeleted(input: {
    teamId: string
    memberProfileIds: string[]
  }): Promise<{ sessionsRevoked: number }> {
    let sessionsRevoked = 0
    for (const profileId of input.memberProfileIds) {
      const revoked = await this.safely(
        "tratar membro do time excluído",
        async () => {
          await this.revokeMcpGrants(input.teamId, profileId)
          const profile = await this.repository.findProfileForRemoval(profileId)
          return this.endAccessIfNoTeamLeft(input.teamId, profileId, profile?.supabaseId ?? null)
        },
        false,
      )
      if (revoked) sessionsRevoked += 1
    }
    return { sessionsRevoked }
  }

  private async notifyOrphans(
    teamId: string,
    removedProfileId: string,
    removedName: string,
    released: ReleasedLead[],
  ): Promise<number> {
    const openLeads = released.filter((lead) => !CLOSED_LEAD_STATUSES.has(lead.status ?? ""))
    if (openLeads.length === 0) return 0

    return this.safely(
      "notificar leads órfãos",
      async () => {
        const recipients = (await this.repository.findRedistributionRecipientIds(teamId)).filter(
          (id) => id !== removedProfileId,
        )
        const uniqueRecipients = Array.from(new Set(recipients))
        if (uniqueRecipients.length === 0) return 0

        const rows: OrphanNotificationRow[] = openLeads.flatMap((lead) =>
          uniqueRecipients.map((recipientProfileId) => ({
            recipientProfileId,
            teamId,
            type: "LEAD_ORPHANED" as const,
            message: buildMessage(lead, removedName),
            metadata: {
              leadId: lead.id,
              leadCode: lead.leadCode,
              leadName: lead.name,
              removedProfileId,
            },
          })),
        )
        await this.repository.createLeadOrphanNotifications(rows)
        this.invalidate({ recipientProfileIds: uniqueRecipients })
        return openLeads.length
      },
      0,
    )
  }

  /**
   * A sessão só cai quando o usuário não tem mais nenhum time. Quem continua com acesso normal em outro
   * time não é afetado (só troca o time ativo, se era o removido). Na dúvida, mantém a sessão.
   */
  private async endAccessIfNoTeamLeft(
    teamId: string,
    removedProfileId: string,
    authUserId: string | null,
  ): Promise<boolean> {
    const remaining = await this.safely<number | null>(
      "contar times restantes",
      () => this.repository.countRemainingTeamMemberships(removedProfileId),
      null,
    )
    if (remaining === null) return false
    if (remaining > 0) {
      await this.safely("trocar o time ativo", () => this.repository.moveActiveTeamAway(removedProfileId, teamId), undefined)
      return false
    }
    return this.revokeSessions(authUserId)
  }

  private async revokeSessions(authUserId: string | null): Promise<boolean> {
    if (!authUserId) return false
    return this.safely(
      "encerrar sessões",
      async () => {
        await this.repository.revokeAuthSessions(authUserId)
        return true
      },
      false,
    )
  }

  private async safely<T>(step: string, run: () => Promise<T>, fallback: T): Promise<T> {
    try {
      return await run()
    } catch (error) {
      console.error(`[MemberRemovalFollowUpService] falha ao ${step}`, {
        message: error instanceof Error ? error.message : "unknown",
      })
      return fallback
    }
  }
}

export const memberRemovalFollowUpService = new MemberRemovalFollowUpService()
