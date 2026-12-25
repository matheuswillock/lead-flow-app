import { describe, expect, mock, test } from "bun:test"
import { LeadStatus } from "@prisma/client"

mock.module("server-only", () => ({}))
mock.module("@/app/api/useCases/radar/syncLeadToRadarInline", () => ({
  syncLeadToRadarInline: mock(async () => undefined),
}))
mock.module("@/app/api/infra/data/repositories/leadActivity/LeadActivityRepository", () => ({
  leadActivityRepository: { create: mock(async () => undefined) },
}))
mock.module(
  "@/app/api/infra/data/repositories/leadCustomField/LeadCustomFieldRepository",
  () => ({
    leadCustomFieldRepository: { listValuesByLeadId: mock(async () => []) },
  }),
)
mock.module("@/app/api/services/teamAutomation/TeamAutomationDispatcherService", () => ({
  teamAutomationDispatcherService: { dispatch: mock(async () => undefined) },
}))
mock.module(
  "@/app/api/services/leadStatusTransitionFieldRequirement/LeadStatusTransitionFieldRequirementService",
  () => ({
    leadStatusTransitionFieldRequirementService: {
      getRequiredFieldsByTargetStatus: mock(async () => []),
    },
  }),
)
mock.module(
  "@/app/api/services/leadStatusTransitionGate/LeadStatusTransitionGateEvaluatorService",
  () => ({
    leadStatusTransitionGateEvaluatorService: {
      evaluate: mock(async () => ({ statusUpdatePatch: {} })),
    },
  }),
)
mock.module("@/app/api/services/teamWebhook/OutboundEventPublisher", () => ({
  outboundEventPublisher: {
    publish: mock(async () => ({ matchedWebhooks: 0, enqueuedWebhooks: 0, failedWebhooks: 0 })),
  },
}))
mock.module("@/app/api/services/teamStatusRule/TeamStatusRuleService", () => ({
  teamStatusRuleService: {
    findActiveByTargetStatus: mock(async () => []),
  },
}))

const { LeadUseCase } = await import("./LeadUseCase")

function makeLead(meetingDate: Date | null) {
  return {
    id: "lead-1",
    leadCode: "A1234A",
    managerId: "manager-1",
    teamId: "team-1",
    assignedTo: null,
    status: LeadStatus.scheduled,
    name: "Ana Souza",
    email: "ana@example.com",
    phone: null,
    cnpj: null,
    razaoSocial: null,
    age: null,
    currentHealthPlan: null,
    currentValue: null,
    referenceHospital: null,
    currentTreatment: null,
    meetingDate,
    meetingTitle: null,
    meetingNotes: null,
    meetingLink: null,
    meetingHeald: null,
    meetingPresenceConfirmed: false,
    meetingPresenceConfirmedAt: null,
    isTransfer: false,
    originChannel: "manual",
    originMetadata: null,
    followUpAt: null,
    followUpNotes: null,
    followUpSourceStatus: null,
    lossReason: null,
    lossReasonDetails: null,
    statusEnteredAt: new Date("2026-01-01T12:00:00.000Z"),
    closerId: "closer-1",
    notes: null,
    createdBy: "profile-1",
    updatedBy: "profile-1",
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-01T00:00:00.000Z"),
    ticket: null,
    contractDueDate: null,
    soldPlan: null,
    meetingType: null,
    isReferral: null,
    referrerLeadId: null,
    referrerName: null,
    referrerPhone: null,
    leadTimeDueAt: null,
    isLeadTimeBreached: false,
  }
}

function createUseCase(existingMeetingDate: Date | null) {
  const existing = makeLead(existingMeetingDate)
  const update = mock(async (_id: string, data: Record<string, unknown>) => ({
    ...existing,
    ...data,
  }))
  const useCase = new LeadUseCase(
    {
      findById: mock(async () => existing),
      update,
    } as never,
    {
      getProfileInfoBySupabaseId: mock(async () => ({
        id: "profile-1",
        fullName: "Ana",
        email: "ana@example.com",
      })),
    } as never,
    {
      publish: mock(async () => ({
        matchedWebhooks: 0,
        enqueuedWebhooks: 0,
        failedWebhooks: 0,
      })),
    } as never,
  )
  return { useCase, update }
}

describe("LeadUseCase.updateLead meetingHeald guard", () => {
  test("rejects meetingHeald='yes' when lead has no effective meetingDate", async () => {
    const { useCase, update } = createUseCase(null)

    const output = await useCase.updateLead("supabase-1", "lead-1", {
      meetingHeald: "yes",
    } as never)

    expect(output.isValid).toBe(false)
    expect(output.errorMessages).toContain(
      "Só é possível marcar reunião realizada a partir do horário da reunião.",
    )
    expect(update).not.toHaveBeenCalled()
  })

  test("rejects meetingHeald='yes' when effective meetingDate is in the future", async () => {
    const futureDate = new Date(Date.now() + 60 * 60 * 1000)
    const { useCase, update } = createUseCase(futureDate)

    const output = await useCase.updateLead("supabase-1", "lead-1", {
      meetingHeald: "yes",
    } as never)

    expect(output.isValid).toBe(false)
    expect(output.errorMessages).toContain(
      "Só é possível marcar reunião realizada a partir do horário da reunião.",
    )
    expect(update).not.toHaveBeenCalled()
  })

  test("allows meetingHeald='yes' when effective meetingDate is in the past", async () => {
    const pastDate = new Date(Date.now() - 60 * 60 * 1000)
    const { useCase, update } = createUseCase(pastDate)

    const output = await useCase.updateLead("supabase-1", "lead-1", {
      meetingHeald: "yes",
    } as never)

    expect(output.isValid).toBe(true)
    expect(update).toHaveBeenCalledTimes(1)
  })
})
