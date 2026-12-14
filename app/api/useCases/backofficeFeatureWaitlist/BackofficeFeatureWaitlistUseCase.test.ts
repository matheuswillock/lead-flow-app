import { describe, expect, it, mock } from "bun:test"
import type { IBackofficeFeatureWaitlistRepository } from "@/app/api/infra/data/repositories/backoffice/backofficeFeatureWaitlist/IBackofficeFeatureWaitlistRepository"
import { BackofficeFeatureWaitlistUseCase } from "./BackofficeFeatureWaitlistUseCase"

describe("BackofficeFeatureWaitlistUseCase", () => {
  it("prioriza a feature discador quando nenhum featureId é informado e lista inscritos", async () => {
    const listEntriesMock = mock(async () => [
      {
        id: "entry-1",
        featureId: "f-discador",
        featureSlug: "discador",
        featureName: "Discador",
        profileId: "p-1",
        userName: "Carlos",
        userEmail: "carlos@corretora.com.br",
        contactPhone: "11999990000",
        accountName: "Corretora Top",
        teamName: "Vendas",
        requesterRole: "master",
        notes: "Queremos testar logo",
        createdAt: new Date("2026-12-13T18:00:00.000Z"),
      },
    ])

    const repo: IBackofficeFeatureWaitlistRepository = {
      listFeaturesWithWaitlistCounts: async () => [
        {
          id: "f-other",
          slug: "outra",
          name: "Outra",
          description: null,
          waitlistEnabled: true,
          isActive: true,
          entryCount: 0,
        },
        {
          id: "f-discador",
          slug: "discador",
          name: "Discador",
          description: "Discador CRM",
          waitlistEnabled: true,
          isActive: true,
          entryCount: 1,
        },
      ],
      listEntries: listEntriesMock,
      findEntryById: async () => ({ id: "entry-1" }),
      deleteEntry: async () => undefined,
    }

    const useCase = new BackofficeFeatureWaitlistUseCase(repo)
    const output = await useCase.getOverview()

    expect(output.isValid).toBe(true)
    expect(listEntriesMock).toHaveBeenCalledWith({ featureId: "f-discador" })
    const result = output.result as { selectedFeatureId: string; entries: Array<{ id: string }> }
    expect(result.selectedFeatureId).toBe("f-discador")
    expect(result.entries).toHaveLength(1)
  })

  it("remove inscrição existente e retorna erro quando o ID não existe", async () => {
    const deleteEntryMock = mock(async () => undefined)
    const repo: IBackofficeFeatureWaitlistRepository = {
      listFeaturesWithWaitlistCounts: async () => [],
      listEntries: async () => [],
      findEntryById: async (id) => (id === "entry-1" ? { id } : null),
      deleteEntry: deleteEntryMock,
    }

    const useCase = new BackofficeFeatureWaitlistUseCase(repo)

    const ok = await useCase.removeEntry("entry-1")
    expect(ok.isValid).toBe(true)
    expect(deleteEntryMock).toHaveBeenCalledWith("entry-1")

    const missing = await useCase.removeEntry("missing")
    expect(missing.isValid).toBe(false)
  })
})
