import { describe, expect, it } from "bun:test"
import { UserFunction, UserRole } from "@prisma/client"
import { WhatsAppStudioConnectionUseCase } from "./WhatsAppStudioConnectionUseCase"
import type { TeamAccess } from "@/app/api/v1/utils/teamAccess"
import type { TeamWhatsAppConnectionRecord } from "@/app/api/infra/data/repositories/whatsappStudio/IWhatsAppStudioRepository"

function makeAccess(overrides: Partial<TeamAccess> = {}): TeamAccess {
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
    teamMember: { role: UserRole.manager, functions: [UserFunction.SDR] },
    ...overrides,
  }
}

function makeConnection(
  overrides: Partial<TeamWhatsAppConnectionRecord> = {},
): TeamWhatsAppConnectionRecord {
  return {
    id: "conn-1",
    teamId: "team-1",
    sessionId: "team-team-1",
    webhookToken: "secret-tok",
    status: "connecting",
    isEnabled: true,
    phoneNumber: null,
    displayName: null,
    qrCode: "2@qr",
    qrCodeImage: "data:image/png;base64,abc",
    connectedAt: null,
    disconnectedReason: null,
    createdByProfileId: "profile-1",
    createdAt: new Date("2026-12-09T12:00:00Z"),
    updatedAt: new Date("2026-12-09T12:00:00Z"),
    ...overrides,
  }
}

describe("WhatsAppStudioConnectionUseCase", () => {
  it("hides QR fields and webhookToken for non-manager members on getConnection", async () => {
    const useCase = new WhatsAppStudioConnectionUseCase(
      {
        findConnectionByTeamId: async () => makeConnection(),
        upsertConnection: async () => makeConnection(),
        updateConnectionBySessionId: async () => makeConnection(),
      },
      {
        createSession: async () => undefined,
        getQrCode: async () => ({
          sessionId: "team-team-1",
          status: "connecting",
          qrCode: "2@qr",
          qrCodeImage: "data:image/png;base64,abc",
          qrCodeUpdatedAt: null,
        }),
        disconnectSession: async () => undefined,
      },
      async () => true,
      (tok) => `https://app.test/api/webhooks/whatsapp/dapi/${tok}`,
    )

    const output = await useCase.getConnection(
      makeAccess({
        isMaster: false,
        canManageTeamWhatsApp: false,
        teamMember: { role: UserRole.operator, functions: [UserFunction.SDR] },
      }),
    )

    expect(output.isValid).toBe(true)
    const result = output.result as {
      hasAddonAccess: boolean
      canManage: boolean
      connection: Record<string, unknown>
    }
    expect(result.hasAddonAccess).toBe(true)
    expect(result.canManage).toBe(false)
    expect(result.connection.qrCode).toBeNull()
    expect(result.connection.qrCodeImage).toBeNull()
    expect(result.connection.webhookToken).toBeUndefined()
  })

  it("creates D-API session, fetches QR and persists connection for delegated manager", async () => {
    let createdSessionId = ""
    let capturedWebhookUrl = ""

    const useCase = new WhatsAppStudioConnectionUseCase(
      {
        findConnectionByTeamId: async () => null,
        upsertConnection: async (input) => makeConnection({ sessionId: input.sessionId }),
        updateConnectionBySessionId: async () => makeConnection(),
      },
      {
        createSession: async (input) => {
          createdSessionId = input.sessionId
          capturedWebhookUrl = input.webhookUrl
        },
        getQrCode: async () => ({
          sessionId: "team-team-1",
          status: "connecting",
          qrCode: "2@qr",
          qrCodeImage: "data:image/png;base64,abc",
          qrCodeUpdatedAt: null,
        }),
        disconnectSession: async () => undefined,
      },
      async () => true,
      (tok) => `https://app.test/api/webhooks/whatsapp/dapi/${tok}`,
    )

    const output = await useCase.connect(
      makeAccess({
        isMaster: false,
        canManageTeamWhatsApp: true,
        teamMember: { role: UserRole.manager, functions: [] },
      }),
    )

    expect(output.isValid).toBe(true)
    expect(createdSessionId).toBe("team-team-1")
    expect(capturedWebhookUrl).toContain("https://app.test/api/webhooks/whatsapp/dapi/")
  })

  it("denies connect when team does not have add-on access", async () => {
    const useCase = new WhatsAppStudioConnectionUseCase(
      {
        findConnectionByTeamId: async () => null,
        upsertConnection: async () => makeConnection(),
        updateConnectionBySessionId: async () => makeConnection(),
      },
      {
        createSession: async () => undefined,
        getQrCode: async () => ({
          sessionId: "team-team-1",
          status: "connecting",
          qrCode: null,
          qrCodeImage: null,
          qrCodeUpdatedAt: null,
        }),
        disconnectSession: async () => undefined,
      },
      async () => false,
    )

    const output = await useCase.connect(makeAccess())
    expect(output.isValid).toBe(false)
    expect(output.errorMessages[0]).toContain("add-on")
  })

  it("disconnects session on D-API and updates status", async () => {
    let disconnectedId = ""
    const useCase = new WhatsAppStudioConnectionUseCase(
      {
        findConnectionByTeamId: async () => makeConnection({ status: "connected" }),
        upsertConnection: async () => makeConnection(),
        updateConnectionBySessionId: async (sessionId, data) =>
          makeConnection({ sessionId, status: data.status ?? "disconnected" }),
      },
      {
        createSession: async () => undefined,
        getQrCode: async () => ({
          sessionId: "team-team-1",
          status: "connecting",
          qrCode: null,
          qrCodeImage: null,
          qrCodeUpdatedAt: null,
        }),
        disconnectSession: async (sessionId) => {
          disconnectedId = sessionId
        },
      },
      async () => true,
    )

    const output = await useCase.disconnect(makeAccess())
    expect(output.isValid).toBe(true)
    expect(disconnectedId).toBe("team-team-1")
  })
})
