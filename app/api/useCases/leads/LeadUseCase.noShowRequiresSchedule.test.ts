import { describe, expect, mock, test } from "bun:test"
import { LeadStatus } from "@prisma/client"

mock.module("server-only", () => ({}))
mock.module("@/app/api/useCases/radar/syncLeadToRadarInline", () => ({
  syncLeadToRadarInline: mock(async () => undefined),
}))
mock.module("@/app/api/infra/data/repositories/leadActivity/LeadActivityRepository", () => ({
  leadActivityRepository: { create: mock(async () => undefined) },
}))
mock.module("@/app/api/services/teamAutomation/TeamAutomationDispatcherService", () => ({
  teamAutomationDispatcherService: { dispatch: mock(async () => undefined) },
}))
mock.module("@/app/api/services/leadStatusTransitionFieldRequirement/LeadStatusTransitionFieldRequirementService", () => ({
  leadStatusTransitionFieldRequirementService: {
    getRequiredFieldsByTargetStatus: mock(async () => []),
  },
}))
mock.module("@/app/api/services/leadStatusTransitionGate/LeadStatusTransitionGateEvaluatorService", () => ({
  leadStatusTransitionGateEvaluatorService: {
    evaluate: mock(async () => ({ statusUpdatePatch: {} })),
  },
}))
mock.module("@/app/api/services/teamWebhook/OutboundEventPublisher", () => ({
  outboundEventPublisher: {
    publish: mock(async () => ({ matchedWebhooks: 0, enqueuedWebhooks: 0, failedWebhooks: 0 })),
  },
}))
mock.module("@/app/api/services/teamStatusRule/TeamStatusRuleService", () => ({
  teamStatusRuleService: { findActiveByTargetStatus: mock(async () => []) },
}))

let scheduleOfLead: { id: string; googleEventId: null } | null = null
mock.module("@/app/api/infra/data/repositories/leadSchedule/LeadScheduleRepository", () => ({
  leadScheduleRepository: {
    findLatestByLeadId: mock(async () => scheduleOfLead),
    delete: mock(async () => undefined),
  },
}))

const { LeadUseCase } = await import("./LeadUseCase")

function createUseCase(currentStatus: LeadStatus) {
  const now = new Date("2026-01-01T12:00:00.000Z")
  const lead = {
    id: "lead-1",
    teamId: "team-1",
    managerId: "m-1",
    status: currentStatus,
    name: "Ana",
    statusEnteredAt: now,
    createdAt: now,
    updatedAt: now,
    meetingDate: now,
  }
  const updateStatus = mock(async (_id: string, status: LeadStatus) => ({ ...lead, status }))
  const useCase = new LeadUseCase(
    { findById: mock(async () => lead), updateStatus } as never,
    {
      getProfileInfoBySupabaseId: mock(async () => ({ id: "profile-1", fullName: "Ana", email: "ana@example.com" })),
    } as never,
    { publish: mock(async () => ({ matchedWebhooks: 0, enqueuedWebhooks: 0, failedWebhooks: 0 })) } as never,
  )
  return { useCase, updateStatus }
}

describe("LeadUseCase — No Show exige agendamento", () => {
  test("recusa mover para No Show um lead sem agendamento", async () => {
    scheduleOfLead = null
    const { useCase, updateStatus } = createUseCase(LeadStatus.new_opportunity)

    const output = await useCase.updateLeadStatus("supabase-1", "lead-1", LeadStatus.no_show)

    expect(output.isValid).toBe(false)
    expect(output.errorMessages.join(" ")).toContain("agendamento")
    expect(updateStatus).not.toHaveBeenCalled()
  })

  test("permite mover para No Show um lead com agendamento", async () => {
    scheduleOfLead = { id: "s-1", googleEventId: null }
    const { useCase, updateStatus } = createUseCase(LeadStatus.scheduled)

    const output = await useCase.updateLeadStatus("supabase-1", "lead-1", LeadStatus.no_show)

    expect(output.isValid).toBe(true)
    expect(updateStatus).toHaveBeenCalled()
  })

  test("recusa criar lead já em No Show sem dados de reunião", async () => {
    const { useCase } = createUseCase(LeadStatus.new_opportunity)

    const output = await useCase.createLead(
      "supabase-1",
      { name: "Ana", phone: "11999999999", status: LeadStatus.no_show } as never,
      "team-1",
    )

    expect(output.isValid).toBe(false)
    expect(output.errorMessages.join(" ")).toContain("agendamento")
  })
})
