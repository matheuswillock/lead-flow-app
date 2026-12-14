import { describe, expect, it, mock } from "bun:test"
import type {
  FeatureWaitlistEntryRecord,
  IFeatureWaitlistRepository,
  UpsertFeatureWaitlistEntryInput,
  WaitlistFeatureRecord,
} from "@/app/api/infra/data/repositories/featureWaitlist/IFeatureWaitlistRepository"
import { FeatureWaitlistUseCase } from "./FeatureWaitlistUseCase"

function makeFeature(overrides?: Partial<WaitlistFeatureRecord>): WaitlistFeatureRecord {
  return {
    id: "feat-discador",
    slug: "discador",
    name: "Discador",
    description: "Discador integrado ao CRM",
    waitlistEnabled: true,
    isActive: true,
    ...overrides,
  }
}

function makeEntry(overrides?: Partial<FeatureWaitlistEntryRecord>): FeatureWaitlistEntryRecord {
  return {
    id: "wl-1",
    featureId: "feat-discador",
    profileId: "prof-1",
    teamId: "team-1",
    teamName: "Comercial SP",
    accountName: "Corretora Exemplo",
    requesterRole: "master",
    contactPhone: "11999990000",
    notes: "Interesse prioritário",
    createdAt: new Date("2026-12-13T18:00:00.000Z"),
    updatedAt: new Date("2026-12-13T18:00:00.000Z"),
    ...overrides,
  }
}

function createRepoMock(overrides?: Partial<IFeatureWaitlistRepository>): IFeatureWaitlistRepository {
  return {
    findFeatureBySlug: async () => makeFeature(),
    findEntryByFeatureAndProfile: async () => null,
    findRequesterContext: async () => ({
      profileId: "prof-1",
      fullName: "Maria Master",
      email: "maria@corretora.com.br",
      phone: "11999990000",
      teamName: "Comercial SP",
      accountName: "Corretora Exemplo",
    }),
    upsertEntry: async (input: UpsertFeatureWaitlistEntryInput) => ({
      entry: makeEntry({
        featureId: input.featureId,
        profileId: input.profileId,
        requesterRole: input.requesterRole,
        contactPhone: input.contactPhone,
        notes: input.notes,
      }),
      created: true,
    }),
    ...overrides,
  }
}

describe("FeatureWaitlistUseCase", () => {
  it("permite Master entrar na lista de espera e dispara o notificador na primeira inscrição", async () => {
    const notifyMock = mock(async () => undefined)
    const useCase = new FeatureWaitlistUseCase(createRepoMock(), notifyMock)

    const output = await useCase.join({
      profileId: "prof-1",
      teamId: "team-1",
      isMaster: true,
      role: "manager",
      featureSlug: "discador",
      contactPhone: "11988887777",
      notes: "Time com 5 SDRs",
    })

    expect(output.isValid).toBe(true)
    expect(notifyMock).toHaveBeenCalledTimes(1)
    expect(notifyMock).toHaveBeenCalledWith(
      expect.objectContaining({
        featureSlug: "discador",
        featureName: "Discador",
        userRole: "master",
        userPhone: "11988887777",
      })
    )
  })

  it("permite Manager (não master) entrar na lista de espera", async () => {
    const notifyMock = mock(async () => undefined)
    const useCase = new FeatureWaitlistUseCase(createRepoMock(), notifyMock)

    const output = await useCase.join({
      profileId: "prof-2",
      teamId: "team-1",
      isMaster: false,
      role: "manager",
      featureSlug: "discador",
    })

    expect(output.isValid).toBe(true)
    expect(notifyMock).toHaveBeenCalledWith(
      expect.objectContaining({
        userRole: "manager",
      })
    )
  })

  it("bloqueia Operator ao consultar ou entrar na lista de espera", async () => {
    const notifyMock = mock(async () => undefined)
    const useCase = new FeatureWaitlistUseCase(createRepoMock(), notifyMock)

    const statusOutput = await useCase.getStatus({
      profileId: "prof-op",
      teamId: "team-1",
      isMaster: false,
      role: "operator",
      featureSlug: "discador",
    })
    expect(statusOutput.isValid).toBe(false)
    expect((statusOutput.result as { code?: string })?.code).toBe("FORBIDDEN")

    const joinOutput = await useCase.join({
      profileId: "prof-op",
      teamId: "team-1",
      isMaster: false,
      role: "operator",
      featureSlug: "discador",
    })
    expect(joinOutput.isValid).toBe(false)
    expect((joinOutput.result as { code?: string })?.code).toBe("FORBIDDEN")
    expect(notifyMock).not.toHaveBeenCalled()
  })

  it("não redispara webhook quando o gestor apenas atualiza uma inscrição já existente", async () => {
    const notifyMock = mock(async () => undefined)
    const useCase = new FeatureWaitlistUseCase(
      createRepoMock({
        upsertEntry: async () => ({
          entry: makeEntry({ notes: "Atualizado" }),
          created: false,
        }),
      }),
      notifyMock
    )

    const output = await useCase.join({
      profileId: "prof-1",
      teamId: "team-1",
      isMaster: true,
      role: "manager",
      featureSlug: "discador",
      notes: "Atualizado",
    })

    expect(output.isValid).toBe(true)
    expect(notifyMock).not.toHaveBeenCalled()
  })

  it("retorna NOT_FOUND quando a feature não está com lista de espera ativa", async () => {
    const useCase = new FeatureWaitlistUseCase(
      createRepoMock({
        findFeatureBySlug: async () => makeFeature({ waitlistEnabled: false }),
      }),
      async () => undefined
    )

    const output = await useCase.getStatus({
      profileId: "prof-1",
      teamId: "team-1",
      isMaster: true,
      role: "manager",
      featureSlug: "discador",
    })

    expect(output.isValid).toBe(false)
    expect((output.result as { code?: string })?.code).toBe("NOT_FOUND")
  })
})
