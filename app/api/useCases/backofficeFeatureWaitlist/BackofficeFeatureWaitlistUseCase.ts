import { Output } from "@/lib/output"
import type { IBackofficeFeatureWaitlistRepository } from "@/app/api/infra/data/repositories/backoffice/backofficeFeatureWaitlist/IBackofficeFeatureWaitlistRepository"
import { backofficeFeatureWaitlistRepository } from "@/app/api/infra/data/repositories/backoffice/backofficeFeatureWaitlist/BackofficeFeatureWaitlistRepository"
import type { IBackofficeFeatureWaitlistUseCase } from "./IBackofficeFeatureWaitlistUseCase"

export class BackofficeFeatureWaitlistUseCase implements IBackofficeFeatureWaitlistUseCase {
  constructor(
    private readonly repository: IBackofficeFeatureWaitlistRepository = backofficeFeatureWaitlistRepository
  ) {}

  async getOverview(params?: { featureId?: string | null }): Promise<Output> {
    try {
      const features = await this.repository.listFeaturesWithWaitlistCounts()
      const selectedFeatureId =
        params?.featureId && features.some((item) => item.id === params.featureId)
          ? params.featureId
          : (features.find((item) => item.slug === "discador")?.id ?? features[0]?.id ?? null)

      const entries = selectedFeatureId
        ? await this.repository.listEntries({ featureId: selectedFeatureId })
        : []

      return new Output(true, [], [], {
        features,
        selectedFeatureId,
        entries: entries.map((entry) => ({
          ...entry,
          createdAt: entry.createdAt.toISOString(),
        })),
      })
    } catch (error) {
      console.error("[BackofficeFeatureWaitlistUseCase][getOverview]", error)
      return new Output(false, [], ["Erro ao carregar lista de espera das funcionalidades"], null)
    }
  }

  async removeEntry(id: string): Promise<Output> {
    try {
      const normalizedId = id.trim()
      if (!normalizedId) {
        return new Output(false, [], ["ID da inscrição é obrigatório"], null)
      }

      const existing = await this.repository.findEntryById(normalizedId)
      if (!existing) {
        return new Output(false, [], ["Inscrição na lista de espera não encontrada"], null)
      }

      await this.repository.deleteEntry(normalizedId)
      return new Output(true, ["Inscrição removida da lista de espera"], [], { id: normalizedId })
    } catch (error) {
      console.error("[BackofficeFeatureWaitlistUseCase][removeEntry]", error)
      return new Output(false, [], ["Erro ao remover inscrição da lista de espera"], null)
    }
  }
}

export const backofficeFeatureWaitlistUseCase = new BackofficeFeatureWaitlistUseCase(
  backofficeFeatureWaitlistRepository
)
