import { describe, expect, it, mock } from "bun:test"
import type { PurgeExpiredInput, PurgeExpiredResult } from "@/app/api/infra/data/repositories/leadDeletion/ILeadDeletionRepository"
import { PURGE_DELETED_LEADS_BUDGET_MS, PurgeDeletedLeadsUseCase } from "./PurgeDeletedLeadsUseCase"

const NOW = new Date("2026-12-22T12:00:00.000Z")

function filesStub(result = { removed: 2, failed: 0 }) {
  return { removePending: mock(async () => result) }
}

describe("PurgeDeletedLeadsUseCase: limite de tempo", () => {
  it("para de chamar lotes ao atingir o orçamento de 200 s, mesmo com leads sobrando", async () => {
    let elapsed = 0
    let counter = 0
    const purgeExpired = mock(async (_input: PurgeExpiredInput): Promise<PurgeExpiredResult> => {
      elapsed += 100_000
      counter += 1
      return { purged: [{ id: `lead-${counter}`, table: "corretor_studio_leads", storagePaths: [] }], failed: [] }
    })
    const files = filesStub()
    const useCase = new PurgeDeletedLeadsUseCase({ purgeExpired }, files, {
      batchSize: 1,
      budgetMs: PURGE_DELETED_LEADS_BUDGET_MS,
      now: () => NOW,
      clock: () => elapsed,
    })

    const output = await useCase.run()

    expect(PURGE_DELETED_LEADS_BUDGET_MS).toBe(200_000)
    expect(purgeExpired).toHaveBeenCalledTimes(2)
    expect(output.isValid).toBe(true)
    expect(output.result).toMatchObject({ purgedLeads: 2, failedLeads: 0, batches: 2, stoppedByTime: true })
    expect(files.removePending).toHaveBeenCalledTimes(1)
  })
})

describe("PurgeDeletedLeadsUseCase: lead que sempre falha", () => {
  it("não repete o lead que falha na mesma execução e purga os demais", async () => {
    const pool = ["falha-ao-purgar", "ok-1", "ok-2"]
    const seenExclusions: string[][] = []
    const purgeExpired = mock(async (input: PurgeExpiredInput): Promise<PurgeExpiredResult> => {
      seenExclusions.push([...(input.excludeIds ?? [])])
      const available = pool.filter((id) => !(input.excludeIds ?? []).includes(id))
      const picked = available.slice(0, input.limit)
      return {
        purged: picked.filter((id) => id !== "falha-ao-purgar").map((id) => ({ id, table: "corretor_studio_leads" as const, storagePaths: [] })),
        failed: picked.filter((id) => id === "falha-ao-purgar").map((id) => ({ id, table: "corretor_studio_leads" as const, error: "PURGA_RECUSADA" })),
      }
    })
    const files = filesStub({ removed: 0, failed: 0 })
    const useCase = new PurgeDeletedLeadsUseCase({ purgeExpired }, files, { batchSize: 1, now: () => NOW, clock: () => 0 })

    const output = await useCase.run()

    expect(output.result).toMatchObject({ purgedLeads: 2, failedLeads: 1, stoppedByTime: false })
    expect(output.isValid).toBe(false)
    const lastCall = seenExclusions.at(-1) ?? []
    expect(lastCall).toContain("falha-ao-purgar")
    expect(seenExclusions.length).toBeLessThanOrEqual(4)
  })

  it("exceção do repositório responde inválido, sem lançar", async () => {
    const purgeExpired = mock(async (): Promise<PurgeExpiredResult> => {
      throw new Error("banco indisponível")
    })
    const useCase = new PurgeDeletedLeadsUseCase({ purgeExpired }, filesStub(), { now: () => NOW, clock: () => 0 })

    const output = await useCase.run()

    expect(output.isValid).toBe(false)
    expect(output.result).toBeNull()
  })
})
