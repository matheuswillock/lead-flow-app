import type { ITeamDirectoryRepository } from "@/app/api/infra/data/repositories/teamDirectory/ITeamDirectoryRepository"
import type {
  DirectoryActor,
  ITeamDirectoryScopeService,
} from "@/app/api/services/teamDirectory/TeamDirectoryScopeService"
import { Output } from "@/lib/output"
import { directoryFailure, directorySuccess, type DirectoryResult } from "./directoryResult"
import { canCancelPayment } from "./paymentAccess"

export type CancelDirectoryPaymentDependencies = {
  scope: ITeamDirectoryScopeService
  directory: Pick<ITeamDirectoryRepository, "findPendingPayments" | "cancelPendingPayment">
}

/** Desiste de um usuário ou time que ainda não foi pago: nada é criado. */
export class CancelDirectoryPaymentUseCase {
  constructor(private readonly dependencies: CancelDirectoryPaymentDependencies) {}

  async execute(input: { actor: DirectoryActor; paymentId: string }): Promise<DirectoryResult> {
    const scope = await this.dependencies.scope.resolve(input.actor)
    const payments = await this.dependencies.directory.findPendingPayments(scope.accountId)
    const payment = payments.find(({ id }) => id === input.paymentId)
    if (!payment || !canCancelPayment(payment, scope)) {
      return directoryFailure(404, "Pagamento pendente não encontrado. Atualize a página")
    }
    const canceled = await this.dependencies.directory.cancelPendingPayment({
      accountId: scope.accountId,
      paymentId: payment.id,
    })
    return canceled
      ? directorySuccess(null, new Output(true, ["Pendência cancelada."], [], null))
      : directoryFailure(409, "Este pagamento já foi concluído. Atualize a página")
  }
}
