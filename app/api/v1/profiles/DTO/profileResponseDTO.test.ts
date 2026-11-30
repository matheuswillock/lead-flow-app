import { describe, expect, it } from "bun:test"
import { createProfileResponseDTO } from "./profileResponseDTO"

const verifiedAt = new Date("2026-11-23T12:34:56.000Z")

function createProfile() {
  return {
    id: "profile-1",
    email: "broker@example.test",
    supabaseId: "5b36cd1a-898b-4545-b8ed-97469fd24a34",
    phone: "(11) 3333-4444",
    whatsappPhoneVerifiedAt: verifiedAt,
    fullName: "Corretor Teste",
    cpfCnpj: null,
    postalCode: null,
    address: null,
    addressNumber: null,
    neighborhood: null,
    complement: null,
    city: null,
    state: null,
    role: "manager" as const,
    functions: [],
    isMaster: false,
    managerId: null,
    profileIconId: null,
    profileIconUrl: null,
    googleConnection: null,
    subscriptionId: null,
    subscriptionStatus: null,
    activeTeamId: null,
    createdAt: verifiedAt,
    updatedAt: verifiedAt,
    operators: [],
  }
}

describe("createProfileResponseDTO contact phone", () => {
  it("returns the account phone and verification state only on the current profile", () => {
    const result = createProfileResponseDTO(createProfile())

    expect(result.phone).toBe("(11) 3333-4444")
    expect(result).not.toHaveProperty("whatsappPhone")
    expect(result.whatsappPhoneVerifiedAt).toBe(verifiedAt.toISOString())
    expect(result.usersAssociated[0]).not.toHaveProperty("phone")
    expect(result.usersAssociated[0]).not.toHaveProperty("whatsappPhoneVerifiedAt")
  })

  it("returns null when the profile has no phone", () => {
    const profile = { ...createProfile(), phone: null, whatsappPhoneVerifiedAt: null }
    const result = createProfileResponseDTO(profile)

    expect(result.phone).toBeNull()
    expect(result).not.toHaveProperty("whatsappPhone")
    expect(result.whatsappPhoneVerifiedAt).toBeNull()
  })
})
