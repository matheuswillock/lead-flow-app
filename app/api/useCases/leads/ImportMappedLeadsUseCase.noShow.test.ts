import { describe, expect, mock, test } from "bun:test"
import { LeadStatus } from "@prisma/client"

mock.module("server-only", () => ({}))
mock.module("@/app/api/services/healthPlans/HealthPlanService", () => ({
  healthPlanService: { listOptions: mock(async () => []) },
}))
mock.module("@/lib/email/email-contact-blocklist", () => ({
  findTeamBlocklistedEmails: mock(async () => new Set<string>()),
}))
mock.module("@/app/api/services/leadDuplicateCheck/LeadDuplicateCheckService", () => ({
  leadDuplicateCheckService: { findCandidates: mock(async () => []) },
}))
mock.module("@/lib/cache/invalidation", () => ({ invalidateTeamLeadsCache: mock(() => undefined) }))

const { ImportMappedLeadsUseCase } = await import("./ImportMappedLeadsUseCase")
const { Output } = await import("@/lib/output")

describe("ImportMappedLeadsUseCase — No Show exige agendamento", () => {
  test("linha com status No Show entra como Nova oportunidade e avisa o motivo", async () => {
    const createLeadFromImport = mock(async () => new Output(true, [], [], { id: "lead-1" }))
    const useCase = new ImportMappedLeadsUseCase(
      { createLeadFromImport } as never,
      { findImportConflicts: mock(async () => []) } as never,
    )

    const output = await useCase.execute({ supabaseId: "s-1", teamId: "t-1" }, [
      { line: 2, name: "Ana", phone: "11999999999", status: "No Show" } as never,
    ])

    const sent = (createLeadFromImport.mock.calls[0] as unknown as [string, { status: LeadStatus }])[1]
    expect(sent.status).toBe(LeadStatus.new_opportunity)
    const result = output.result as { createdWithDefaultStatus: number; issues: { kind: string; reason: string }[] }
    expect(result.createdWithDefaultStatus).toBe(1)
    expect(result.issues[0]?.reason).toContain("exige agendamento")
  })
})
