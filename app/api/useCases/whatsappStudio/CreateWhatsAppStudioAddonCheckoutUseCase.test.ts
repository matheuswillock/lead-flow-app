import { describe, expect, it } from "bun:test"
import { UserFunction, UserRole } from "@prisma/client"
import { Output } from "@/lib/output"
import { CreateWhatsAppStudioAddonCheckoutUseCase } from "./CreateWhatsAppStudioAddonCheckoutUseCase"
import type { TeamAccess } from "@/app/api/v1/utils/teamAccess"

function makeTeamAccess(overrides: Partial<TeamAccess> = {}): TeamAccess {
  return {
    supabaseId: "supa-1",
    teamId: "team-1",
    profileId: "profile-1",
    profileEmail: "master@example.com",
    profileName: "Master",
    isMaster: true,
    managerId: "profile-1",
    canCreateAccountUsers: true,
    canManageAccountTeams: true,
    canTransferAccountLeads: true,
    canViewAllTeams: true,
    canManageTeamWhatsApp: true,
    userTimezone: "America/Sao_Paulo",
    teamMember: {
      role: UserRole.manager,
      functions: [UserFunction.SDR],
    },
    ...overrides,
  }
}

describe("CreateWhatsAppStudioAddonCheckoutUseCase", () => {
  it("denies operator without connection management permission", async () => {
    const useCase = new CreateWhatsAppStudioAddonCheckoutUseCase(
      { findActiveWhatsAppAddonProduct: async () => ({ id: "prod-1", name: "WhatsApp", priceMonthly: 99 }) },
      async () => false,
      async () => new Output(true, [], [], null),
    )

    const output = await useCase.execute({
      access: makeTeamAccess({
        isMaster: false,
        canManageTeamWhatsApp: false,
        teamMember: { role: UserRole.operator, functions: [UserFunction.SDR] },
      }),
    })

    expect(output.isValid).toBe(false)
    expect(output.errorMessages[0]).toContain("Master")
  })

  it("rejects checkout when add-on is already active", async () => {
    const useCase = new CreateWhatsAppStudioAddonCheckoutUseCase(
      { findActiveWhatsAppAddonProduct: async () => ({ id: "prod-1", name: "WhatsApp", priceMonthly: 99 }) },
      async () => true,
      async () => new Output(true, [], [], null),
    )

    const output = await useCase.execute({ access: makeTeamAccess() })
    expect(output.isValid).toBe(false)
    expect(output.errorMessages[0]).toContain("já está ativo")
  })

  it("creates feature_addon platform checkout when product is configured", async () => {
    let capturedProductSlug = ""
    const useCase = new CreateWhatsAppStudioAddonCheckoutUseCase(
      {
        findActiveWhatsAppAddonProduct: async () => ({
          id: "prod-1",
          name: "WhatsApp Studio",
          priceMonthly: 149.9,
        }),
      },
      async () => false,
      async (input) => {
        capturedProductSlug = input.productSlug
        return new Output(true, [], [], {
          checkoutId: "purchase-1",
          checkoutUrl: "/addon-checkout/purchase-1",
        })
      },
    )

    const output = await useCase.execute({ access: makeTeamAccess(), billingType: "PIX" })
    expect(output.isValid).toBe(true)
    expect(capturedProductSlug).toBe("whatsapp")
    expect((output.result as { checkoutUrl: string }).checkoutUrl).toBe("/addon-checkout/purchase-1")
  })
})
