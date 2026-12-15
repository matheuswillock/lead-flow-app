import { describe, expect, mock, test } from "bun:test"

mock.module("server-only", () => ({}))

const leadUpdate = mock(async (_args: unknown) => undefined)
let leadStatus: string = "no_show"
mock.module("@/app/api/infra/data/prisma", () => ({
  prisma: {
    lead: {
      findUnique: mock(async () => ({ status: leadStatus })),
      update: leadUpdate,
    },
  },
}))

const scheduleDelete = mock(async (_id: string) => undefined)
mock.module("@/app/api/infra/data/repositories/leadSchedule/LeadScheduleRepository", () => ({
  leadScheduleRepository: {
    findLatestByLeadId: mock(async () => ({ id: "s-1" })),
    delete: scheduleDelete,
  },
}))
mock.module("@/app/api/infra/data/repositories/lead/LeadRepository", () => ({ leadRepository: {} }))

const { studioBotActionRepository } = await import("./StudioBotActionRepository")

describe("Bethânia — cancelar reunião", () => {
  test.each(["no_show", "scheduled"])("lead %s volta para Nova oportunidade e perde os dados de reunião", async (status) => {
    leadStatus = status
    leadUpdate.mockClear()

    await studioBotActionRepository.cancelLatestSchedule("lead-1")

    expect(scheduleDelete).toHaveBeenCalledWith("s-1")
    const call = leadUpdate.mock.calls[0]?.[0] as { data: Record<string, unknown> }
    expect(call.data.status).toBe("new_opportunity")
    expect(call.data.meetingDate).toBeNull()
  })

  test("lead em outro status mantém o status", async () => {
    leadStatus = "offerNegotiation"
    leadUpdate.mockClear()

    await studioBotActionRepository.cancelLatestSchedule("lead-1")

    const call = leadUpdate.mock.calls[0]?.[0] as { data: Record<string, unknown> }
    expect(call.data.status).toBe("offerNegotiation")
  })
})
