import { beforeEach, describe, expect, it, mock } from "bun:test"

const findMany = mock(async () => [])
const findFirst = mock(async () => ({ id: "tag-1" }))
const update = mock(async () => ({
  id: "tag-1",
  teamId: "team-1",
  name: "VIP",
  color: "#112233",
  sortOrder: 1,
  _count: { assignments: 3 },
  createdAt: new Date("2026-01-01T00:00:00.000Z"),
  updatedAt: new Date("2026-01-02T00:00:00.000Z"),
}))

mock.module("@/app/api/infra/data/prisma", () => ({
  prisma: {
    leadTag: { findMany, findFirst, update },
  },
}))

const { leadTagUseCase } = await import("./LeadTagUseCase")

describe("LeadTagUseCase", () => {
  beforeEach(() => {
    findMany.mockReset()
    findFirst.mockReset()
    update.mockReset()
    findFirst.mockResolvedValue({ id: "tag-1" })
    update.mockResolvedValue({
      id: "tag-1",
      teamId: "team-1",
      name: "VIP",
      color: "#112233",
      sortOrder: 1,
      _count: { assignments: 3 },
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
      updatedAt: new Date("2026-01-02T00:00:00.000Z"),
    })
  })

  it("returns the exact assigned-lead count for each team tag", async () => {
    findMany.mockResolvedValue([{
      id: "tag-1",
      teamId: "team-1",
      name: "VIP",
      color: "#112233",
      sortOrder: 1,
      _count: { assignments: 12 },
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
      updatedAt: new Date("2026-01-02T00:00:00.000Z"),
    }] as never)

    const result = await leadTagUseCase.listTeamTags("team-1")

    expect(result.result).toMatchObject([{ id: "tag-1", assignmentCount: 12 }])
  })

  it("updates a team tag and returns its current assignment count", async () => {
    const result = await leadTagUseCase.updateTeamTag("team-1", "tag-1", "VIP", "#112233")

    expect(findFirst).toHaveBeenCalledWith({
      where: { id: "tag-1", teamId: "team-1" },
      select: { id: true },
    })
    expect(update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: "tag-1" },
      data: { name: "VIP", color: "#112233" },
    }))
    expect(result.result).toMatchObject({ id: "tag-1", assignmentCount: 3 })
  })

  it("rejects invalid colors without querying or updating a tag", async () => {
    const result = await leadTagUseCase.updateTeamTag("team-1", "tag-1", "VIP", "red")

    expect(result.isValid).toBe(false)
    expect(findFirst).not.toHaveBeenCalled()
    expect(update).not.toHaveBeenCalled()
  })
})
