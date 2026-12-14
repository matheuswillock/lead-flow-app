import { describe, expect, it, mock } from "bun:test"

mock.module("server-only", () => ({}))
const logAudit = mock(async () => undefined)
mock.module("@/app/api/infra/data/repositories/profile/ProfileRepository", () => ({ profileRepository: {} }))
mock.module("@/app/api/services/audit/AuditLogService", () => ({ auditLogService: { logAudit } }))

const { RegisterNewUserProfile } = await import("./ProfileUseCase")

const baseProfile = {
  id: "profile-1",
  supabaseId: "user-1",
  fullName: "Test User",
  email: "test@example.com",
  phone: "11987654321",
  isMaster: true,
  functions: [],
}

function createUseCase(phone = baseProfile.phone) {
  const profile = { ...baseProfile, phone }
  const updateProfile = mock(async (_supabaseId: string, updates: Record<string, unknown>) => ({ ...profile, ...updates }))
  const repository = {
    findBySupabaseId: mock(async () => profile),
    existingByEmailOrPhone: mock(async () => false),
    updateProfile,
  }
  return { useCase: new RegisterNewUserProfile(repository as never), repository }
}

describe("profile phone verification invalidation", () => {
  it("clears verification when the account phone changes", async () => {
    const { useCase, repository } = createUseCase()

    await useCase.updateProfile("user-1", { phone: "(11) 98888-7777" })

    expect(repository.updateProfile).toHaveBeenCalled()
    expect(repository.updateProfile.mock.calls[0]?.[1]?.whatsappPhoneVerifiedAt).toBeNull()
  })

  it("keeps verification when only the phone formatting changes", async () => {
    const { useCase, repository } = createUseCase()

    await useCase.updateProfile("user-1", { phone: "(11) 98765-4321" })

    expect(repository.updateProfile).toHaveBeenCalled()
    expect(repository.updateProfile.mock.calls[0]?.[1]?.whatsappPhoneVerifiedAt).toBeUndefined()
  })
})
