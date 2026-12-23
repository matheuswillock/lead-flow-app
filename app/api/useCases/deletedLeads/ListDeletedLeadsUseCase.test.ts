import { describe, expect, it } from "bun:test"
import type { ILeadDeletionRepository } from "@/app/api/infra/data/repositories/leadDeletion/ILeadDeletionRepository"
import type { DeletedLeadListParams } from "./deletedLeadQuery"
import { ListDeletedLeadsUseCase, type DeletedLeadListPayload } from "./ListDeletedLeadsUseCase"

const NOW = new Date("2026-12-22T15:00:00.000Z")
const TEAM_ID = "22222222-2222-4222-8222-222222222222"
const PARAMS = {} as DeletedLeadListParams
const EMPTY_LIST = { items: [], total: 0, options: { deletedBy: [], sdr: [], closer: [] } }

function makeUseCase(pausedUntil: Date | null, guardReads: string[]) {
  const repository: Pick<ILeadDeletionRepository, "list" | "getDeletionPausedUntil"> = {
    list: async () => EMPTY_LIST,
    getDeletionPausedUntil: async (input) => {
      guardReads.push(input.teamId)
      return pausedUntil
    },
  }
  return new ListDeletedLeadsUseCase({ repository, now: () => NOW })
}

describe("ListDeletedLeadsUseCase: aviso de pausa", () => {
  it("expõe deletionPausedUntil quando o time está pausado", async () => {
    const pausedUntil = new Date("2026-12-22T15:10:00.000Z")
    const guardReads: string[] = []
    const output = await makeUseCase(pausedUntil, guardReads).execute({
      scope: { kind: "team", teamId: TEAM_ID },
      params: PARAMS,
    })

    expect((output.result as DeletedLeadListPayload).deletionPausedUntil).toBe(pausedUntil.toISOString())
    expect(guardReads).toEqual([TEAM_ID])
  })

  it("deletionPausedUntil é null quando não há pausa", async () => {
    const output = await makeUseCase(null, []).execute({
      scope: { kind: "team", teamId: TEAM_ID },
      params: PARAMS,
    })

    expect((output.result as DeletedLeadListPayload).deletionPausedUntil).toBeNull()
  })

  it("no escopo do backoffice não consulta a guarda de um time", async () => {
    const guardReads: string[] = []
    const output = await makeUseCase(new Date("2026-12-22T15:10:00.000Z"), guardReads).execute({
      scope: { kind: "backoffice", leadKinds: ["studio", "backoffice"] },
      params: PARAMS,
    })

    expect((output.result as DeletedLeadListPayload).deletionPausedUntil).toBeNull()
    expect(guardReads).toEqual([])
  })
})
