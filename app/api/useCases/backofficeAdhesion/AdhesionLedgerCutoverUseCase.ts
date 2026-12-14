import { Output } from "@/lib/output"
import type { IBackofficeAdhesionLedgerCutoverRepository } from "@/app/api/infra/data/repositories/backoffice/backofficeAdhesionLedgerCutover/IBackofficeAdhesionLedgerCutoverRepository"

export type AdhesionLedgerCutoverDependencies = {
  repository: IBackofficeAdhesionLedgerCutoverRepository
  /** Corte de uma adesão: cancela no provider de origem o que venceu e libera para o provider ativo. */
  cutover: (adhesionId: string, now: Date) => Promise<{ canceled: number; failed: number }>
}

/**
 * Corte diário no vencimento (decisões 26–28): cobrança emitida por outro provider que venceu é
 * encerrada pelo adapter de origem, para não ser paga fora do provider ativo. Falha de uma adesão
 * não interrompe as demais; o lote só é inválido quando alguma cobrança não pôde ser encerrada.
 */
export class AdhesionLedgerCutoverUseCase {
  constructor(private readonly dependencies: AdhesionLedgerCutoverDependencies) {}

  async execute(now: Date): Promise<Output> {
    const adhesionIds = await this.dependencies.repository.listWithLiveCharges()
    let canceled = 0
    let failed = 0
    for (const adhesionId of adhesionIds) {
      try {
        const result = await this.dependencies.cutover(adhesionId, now)
        canceled += result.canceled
        failed += result.failed
      } catch (error) {
        failed += 1
        console.error("[AdhesionLedgerCutoverUseCase][execute]", {
          adhesionId,
          error: error instanceof Error ? error.message : "erro",
        })
      }
    }
    const summary = { checked: adhesionIds.length, canceled, failed }
    return failed > 0
      ? new Output(false, [], [`${failed} cobrança(s) vencida(s) não puderam ser encerradas`], summary)
      : new Output(true, [`${canceled} cobrança(s) vencida(s) encerrada(s)`], [], summary)
  }
}

export function createAdhesionLedgerCutoverUseCase(): AdhesionLedgerCutoverUseCase {
  return new AdhesionLedgerCutoverUseCase({
    repository: {
      listWithLiveCharges: async () => {
        const { backofficeAdhesionLedgerCutoverRepository } = await import(
          "@/app/api/infra/data/repositories/backoffice/backofficeAdhesionLedgerCutover/BackofficeAdhesionLedgerCutoverRepository"
        )
        return backofficeAdhesionLedgerCutoverRepository.listWithLiveCharges()
      },
    },
    cutover: async (adhesionId, now) => {
      const { backofficeAdhesionService } = await import("@/app/api/services/backofficeAdhesion/BackofficeAdhesionService")
      return backofficeAdhesionService.cutoverDueLedgerCharges(adhesionId, now)
    },
  })
}
