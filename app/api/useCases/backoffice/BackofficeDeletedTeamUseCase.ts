import type { IBackofficeDeletedTeamRepository } from "@/app/api/infra/data/repositories/backoffice/deletedTeam/IBackofficeDeletedTeamRepository"
import { Output } from "@/lib/output"

export type DeletedTeamRestoreFailure = "not_deleted" | "master_deleted"

export interface IBackofficeDeletedTeamBilling {
  syncBillingAfterUsageChange(masterId: string, reason: string): Promise<void>
}

const FAILURE_MESSAGES: Record<DeletedTeamRestoreFailure, string> = {
  not_deleted: "Time não está excluído ou não existe",
  master_deleted: "O master deste time foi excluído; a conta precisa voltar antes do time",
}

/**
 * Restaura um time da lixeira. Os leads continuam na lixeira (têm fluxo próprio) e os canais não são
 * religados. A cobrança é recalculada pelo mesmo caminho da criação de time no backoffice.
 */
export class BackofficeDeletedTeamUseCase {
  constructor(
    private readonly repository: IBackofficeDeletedTeamRepository,
    private readonly billing: IBackofficeDeletedTeamBilling,
  ) {}

  async restoreTeam(input: { teamId: string; actorProfileId: string }): Promise<Output> {
    const team = await this.repository.findDeletedTeam(input.teamId)
    if (!team) return this.failure("not_deleted")
    if (team.masterDeleted) return this.failure("master_deleted")

    const restored = await this.repository.restoreTeam({
      teamId: team.id,
      masterId: team.masterId,
      actorProfileId: input.actorProfileId,
    })
    if (!restored) return this.failure("not_deleted")

    await this.billing.syncBillingAfterUsageChange(team.masterId, "add_team")
    console.info("[BackofficeDeletedTeamUseCase][restoreTeam] Time restaurado:", team.id)
    return new Output(true, ["Time restaurado com sucesso"], [], { teamId: team.id, name: team.name })
  }

  private failure(code: DeletedTeamRestoreFailure): Output {
    return new Output(false, [], [FAILURE_MESSAGES[code]], { code })
  }
}
