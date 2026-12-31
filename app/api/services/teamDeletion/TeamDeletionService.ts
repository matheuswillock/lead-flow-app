import { STORAGE_BUCKETS } from "@/lib/supabase/storage"
import type {
  ITeamBillingSync,
  ITeamDeleter,
  ITeamDeletionSnapshotSource,
  ITeamMemberFollowUp,
  ITeamRemover,
  ITeamStorageCleaner,
  TeamDeletionResult,
  TeamStorageItem,
} from "@/app/api/shared/teamDeletion/teamDeletionTypes"

/**
 * Exclusão do time e o que vem depois: os leads vão para a lixeira (não são apagados), usuários que só
 * estavam nele perdem o acesso, os arquivos que não são de lead saem do armazenamento e a cobrança é
 * recalculada. Arquivos de lead (anexos e contratos) continuam no Storage: o lead pode ser restaurado.
 * Só a exclusão em si é obrigatória: falha nas demais etapas é registrada e não desfaz nada.
 */
export class TeamDeletionService implements ITeamDeleter {
  constructor(
    private readonly snapshots: ITeamDeletionSnapshotSource,
    private readonly teamRemover: ITeamRemover,
    private readonly memberFollowUp: ITeamMemberFollowUp,
    private readonly storageCleaner: ITeamStorageCleaner,
    private readonly billing: ITeamBillingSync,
  ) {}

  async deleteNow(input: {
    teamId: string
    actorProfileId: string
    billingOwnerId: string
  }): Promise<TeamDeletionResult> {
    const snapshot = await this.snapshots.snapshot(input.teamId)
    const result: TeamDeletionResult = { leads: snapshot.leadCount, members: snapshot.memberCount }

    const output = await this.teamRemover.deleteTeam(input.teamId, input.actorProfileId, result)
    if (!output.isValid) {
      throw new Error(output.errorMessages[0] ?? "Erro interno ao deletar time")
    }

    await this.safely("tratar usuários", () =>
      this.memberFollowUp.handleTeamDeleted({ teamId: input.teamId, memberProfileIds: snapshot.memberProfileIds }),
    )
    await this.safely("apagar arquivos", () => this.removeNonLeadFiles(snapshot.storagePaths))
    await this.safely("recalcular cobrança", () =>
      this.billing.syncBillingAfterUsageChange(input.billingOwnerId, "remove_team"),
    )
    return result
  }

  /** Arquivo de lead preservado (lixeira) nunca sai do Storage por causa da exclusão do time. */
  private async removeNonLeadFiles(items: TeamStorageItem[]): Promise<void> {
    const removable = items.filter((item) => item.bucket !== STORAGE_BUCKETS.LEAD_ATTACHMENTS)
    if (removable.length === 0) return
    await this.storageCleaner.removeFiles(removable)
  }

  private async safely(step: string, run: () => Promise<unknown>): Promise<void> {
    try {
      await run()
    } catch (error) {
      console.error(`[TeamDeletionService] falha ao ${step}`, {
        message: error instanceof Error ? error.message : "unknown",
      })
    }
  }
}
