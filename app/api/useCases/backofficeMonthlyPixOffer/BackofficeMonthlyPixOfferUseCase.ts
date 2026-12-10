import { Output } from "@/lib/output"
import {
  backofficeMonthlyPixOfferRepository,
} from "@/app/api/infra/data/repositories/backofficeMonthlyPixOffer/BackofficeMonthlyPixOfferRepository"
import type { IBackofficeMonthlyPixOfferRepository } from "@/app/api/infra/data/repositories/backofficeMonthlyPixOffer/IBackofficeMonthlyPixOfferRepository"
import type { IBackofficeMonthlyPixOfferUseCase } from "./IBackofficeMonthlyPixOfferUseCase"

export class BackofficeMonthlyPixOfferUseCase implements IBackofficeMonthlyPixOfferUseCase {
  constructor(private readonly repository: IBackofficeMonthlyPixOfferRepository) {}

  async list(): Promise<Output> {
    try {
      const masters = await this.repository.listMasters()
      return new Output(true, [], [], { masters })
    } catch (error) {
      console.error("[BackofficeMonthlyPixOfferUseCase][list]", error)
      return new Output(false, [], ["Não foi possível carregar os masters"], null)
    }
  }

  async setEnabled(input: { profileId: string; enabled: boolean }): Promise<Output> {
    try {
      const profileId = input.profileId?.trim()
      if (!profileId) {
        return new Output(false, [], ["Selecione um master válido"], null)
      }
      if (typeof input.enabled !== "boolean") {
        return new Output(false, [], ["Informe se a liberação deve estar ativa ou inativa"], null)
      }

      const updated = await this.repository.setMonthlyPixOffer(profileId, input.enabled)
      if (!updated) {
        return new Output(false, [], ["Master não encontrado"], null)
      }

      return new Output(
        true,
        [input.enabled ? "Plano mensal PIX liberado para o master" : "Plano mensal PIX removido do master"],
        [],
        updated,
      )
    } catch (error) {
      console.error("[BackofficeMonthlyPixOfferUseCase][setEnabled]", error)
      return new Output(false, [], ["Não foi possível atualizar a liberação do master"], null)
    }
  }
}

export const backofficeMonthlyPixOfferUseCase = new BackofficeMonthlyPixOfferUseCase(
  backofficeMonthlyPixOfferRepository,
)
