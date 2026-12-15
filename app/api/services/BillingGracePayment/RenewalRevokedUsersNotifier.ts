import type {
  IBillingGracePaymentRepository,
  RevokedLeadRelease,
} from "@/app/api/infra/data/repositories/billingGracePayment/IBillingGracePaymentRepository"
import type {
  IMemberRemovalRepository,
  OrphanNotificationRow,
} from "@/app/api/infra/data/repositories/memberRemoval/IMemberRemovalRepository"
import { CLOSED_LEAD_STATUSES } from "@/app/api/shared/leads/closedLeadStatuses"

export type RenewalRevokedUsersNotice = {
  revokedProfileIds: string[]
  releasedLeads: RevokedLeadRelease[]
}

export type RenewalRevokedUsersNotifierDeps = {
  profiles: Pick<IBillingGracePaymentRepository, "findProfilesForRenewalNotice">
  removal: Pick<IMemberRemovalRepository, "findRedistributionRecipientIds" | "createLeadOrphanNotifications">
  email: { sendRenewalAccessRemovedEmail(data: { userName: string; userEmail: string }): Promise<unknown> }
  invalidate: (input: { recipientProfileIds: string[] }) => void
}

function buildOrphanMessage(lead: RevokedLeadRelease): string {
  return `O lead ${lead.name} ficou sem responsável porque o usuário que o atendia saiu da conta na renovação. Redistribua o lead.`
}

/**
 * Depois que a renovação é concluída: usuários revogados recebem um e-mail avisando que o acesso
 * foi encerrado por escolha do master, e master e gestores recebem um aviso por lead aberto que ficou
 * sem responsável. Cada etapa falha sozinha: a renovação já foi concluída e nenhum erro aqui a desfaz.
 */
export class RenewalRevokedUsersNotifier {
  constructor(private readonly deps: RenewalRevokedUsersNotifierDeps) {}

  async notify(notice: RenewalRevokedUsersNotice): Promise<void> {
    if (notice.revokedProfileIds.length === 0) return
    await this.safely("enviar e-mails de acesso removido", () => this.sendAccessEmails(notice.revokedProfileIds))
    await this.safely("notificar leads sem responsável", () =>
      this.notifyOrphans(notice.releasedLeads, notice.revokedProfileIds),
    )
  }

  private async sendAccessEmails(revokedProfileIds: string[]): Promise<void> {
    const profiles = await this.deps.profiles.findProfilesForRenewalNotice(revokedProfileIds)
    await Promise.all(
      profiles.map((profile) =>
        this.safely(`enviar e-mail para ${profile.id}`, () =>
          this.deps.email.sendRenewalAccessRemovedEmail({
            userName: profile.fullName?.trim() || profile.email,
            userEmail: profile.email,
          }),
        ),
      ),
    )
  }

  private async notifyOrphans(released: RevokedLeadRelease[], revokedProfileIds: string[]): Promise<void> {
    const openLeadsByTeam = new Map<string, RevokedLeadRelease[]>()
    for (const lead of released) {
      if (!lead.teamId || CLOSED_LEAD_STATUSES.has(lead.status ?? "")) continue
      openLeadsByTeam.set(lead.teamId, [...(openLeadsByTeam.get(lead.teamId) ?? []), lead])
    }

    for (const [teamId, leads] of openLeadsByTeam) {
      const recipients = Array.from(
        new Set(
          (await this.deps.removal.findRedistributionRecipientIds(teamId)).filter(
            (id) => !revokedProfileIds.includes(id),
          ),
        ),
      )
      if (recipients.length === 0) continue

      const rows: OrphanNotificationRow[] = leads.flatMap((lead) =>
        recipients.map((recipientProfileId) => ({
          recipientProfileId,
          teamId,
          type: "LEAD_ORPHANED" as const,
          message: buildOrphanMessage(lead),
          metadata: { leadId: lead.id, leadCode: lead.leadCode, leadName: lead.name, reason: "renewal_revoked" },
        })),
      )
      await this.deps.removal.createLeadOrphanNotifications(rows)
      this.deps.invalidate({ recipientProfileIds: recipients })
    }
  }

  private async safely(label: string, action: () => Promise<unknown>): Promise<void> {
    try {
      await action()
    } catch (error) {
      console.error(`[RenewalRevokedUsersNotifier] falha ao ${label}`, error)
    }
  }
}
