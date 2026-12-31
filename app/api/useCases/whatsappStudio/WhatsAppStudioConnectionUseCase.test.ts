import { afterEach, beforeEach, describe, expect, it } from "bun:test"
import { UserFunction, UserRole } from "@prisma/client"
import { WhatsAppStudioConnectionUseCase } from "./WhatsAppStudioConnectionUseCase"
import { DApiProviderError } from "@/app/api/services/whatsappStudio/provider/DApiWhatsAppProvider"
import type { TeamAccess } from "@/app/api/v1/utils/teamAccess"
import type { TeamWhatsAppConnectionRecord } from "@/app/api/infra/data/repositories/whatsappStudio/IWhatsAppStudioRepository"

const originalAppUrl = process.env.NEXT_PUBLIC_APP_URL

beforeEach(() => {
  process.env.NEXT_PUBLIC_APP_URL = "https://app.example.com"
})

afterEach(() => {
  if (originalAppUrl === undefined) {
    delete process.env.NEXT_PUBLIC_APP_URL
  } else {
    process.env.NEXT_PUBLIC_APP_URL = originalAppUrl
  }
})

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
        reconnectSession: async () => undefined,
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
      async () => true,
      async () => ({ canRequest: false, canView: false }),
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
      features: { audioRecording: boolean }
      connection: Record<string, unknown>
    }
    expect(result.hasAddonAccess).toBe(true)
    expect(result.canManage).toBe(false)
    expect(result.features.audioRecording).toBe(true)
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
        reconnectSession: async () => undefined,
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
        reconnectSession: async () => undefined,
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
        reconnectSession: async () => undefined,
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

  it("registers the connection before provisioning so the first QR webhook can find it", async () => {
    let registered = false
    const useCase = new WhatsAppStudioConnectionUseCase(
      {
        findConnectionByTeamId: async () => null,
        upsertConnection: async (input) => {
          registered = true
          return makeConnection({ status: input.status, qrCodeImage: input.qrCodeImage ?? null })
        },
        updateConnectionBySessionId: async () => makeConnection(),
      },
      {
        createSession: async () => {
          expect(registered).toBe(true)
        },
        reconnectSession: async () => undefined,
        getQrCode: async () => ({
          sessionId: "team-team-1",
          status: "connecting",
          qrCode: null,
          qrCodeImage: null,
          qrCodeUpdatedAt: null,
        }),
        disconnectSession: async () => undefined,
      },
      async () => true,
    )

    expect((await useCase.connect(makeAccess())).isValid).toBe(true)
  })

  it("refreshes an initially missing QR while connecting without another click", async () => {
    let saved: TeamWhatsAppConnectionRecord = makeConnection({
      status: "connecting",
      qrCode: null,
      qrCodeImage: null,
    })
    const useCase = new WhatsAppStudioConnectionUseCase(
      {
        findConnectionByTeamId: async () => saved,
        upsertConnection: async () => saved,
        updateConnectionBySessionId: async (_sessionId, data) => {
          saved = makeConnection({ ...saved, ...data })
          return saved
        },
      },
      {
        createSession: async () => undefined,
        reconnectSession: async () => undefined,
        getQrCode: async () => ({
          sessionId: saved.sessionId,
          status: "connecting",
          qrCode: "2@fresh",
          qrCodeImage: "data:image/png;base64,fresh",
          qrCodeUpdatedAt: null,
        }),
        disconnectSession: async () => undefined,
      },
      async () => true,
      undefined,
      async () => false,
      async () => ({ canRequest: false, canView: false }),
    )

    const result = (await useCase.getConnection(makeAccess())).result as {
      connection: { qrCodeImage: string | null }
    }
    expect(result.connection.qrCodeImage).toBe("data:image/png;base64,fresh")
  })

  it("keeps waiting when D-API has not generated the first QR yet", async () => {
    let saved = makeConnection({ status: "disconnected", qrCode: null, qrCodeImage: null })
    const useCase = new WhatsAppStudioConnectionUseCase(
      {
        findConnectionByTeamId: async () => saved,
        upsertConnection: async (input) => {
          saved = makeConnection({ ...saved, status: input.status, qrCodeImage: input.qrCodeImage ?? null })
          return saved
        },
        updateConnectionBySessionId: async () => saved,
      },
      {
        createSession: async () => undefined,
        reconnectSession: async () => undefined,
        getQrCode: async () => {
          throw new DApiProviderError("QR code not available", 404)
        },
        disconnectSession: async () => undefined,
      },
      async () => true,
      undefined,
      async () => false,
      async () => ({ canRequest: false, canView: false }),
    )

    const output = await useCase.connect(makeAccess())
    expect(output.isValid).toBe(true)
    expect((output.result as { connection: { status: string } }).connection.status).toBe("connecting")
  })

  it("restarts the retained provider session after a manual disconnect", async () => {
    let saved = makeConnection({ status: "disconnected", qrCode: null, qrCodeImage: null })
    let restarted = false
    const useCase = new WhatsAppStudioConnectionUseCase(
      {
        findConnectionByTeamId: async () => saved,
        upsertConnection: async (input) => {
          saved = makeConnection({ ...saved, status: input.status })
          return saved
        },
        updateConnectionBySessionId: async (_sessionId, data) => {
          saved = makeConnection({ ...saved, ...data })
          return saved
        },
      },
      {
        createSession: async () => undefined,
        reconnectSession: async () => {
          restarted = true
        },
        getQrCode: async () => ({
          sessionId: saved.sessionId,
          status: "connecting",
          qrCode: "2@fresh",
          qrCodeImage: "data:image/png;base64,fresh",
          qrCodeUpdatedAt: null,
        }),
        disconnectSession: async () => undefined,
      },
      async () => true,
    )

    expect((await useCase.connect(makeAccess())).isValid).toBe(true)
    expect(restarted).toBe(true)
  })

  it("restores disconnected status when provider rejects a reconnect attempt", async () => {
    let saved = makeConnection({ status: "disconnected", qrCode: null, qrCodeImage: null })
    const useCase = new WhatsAppStudioConnectionUseCase(
      {
        findConnectionByTeamId: async () => saved,
        upsertConnection: async (input) => {
          saved = makeConnection({ ...saved, status: input.status })
          return saved
        },
        updateConnectionBySessionId: async (_sessionId, data) => {
          saved = makeConnection({ ...saved, ...data })
          return saved
        },
      },
      {
        createSession: async () => undefined,
        reconnectSession: async () => {
          throw new DApiProviderError("provider unavailable", 503)
        },
        getQrCode: async () => ({
          sessionId: saved.sessionId,
          status: "connecting",
          qrCode: null,
          qrCodeImage: null,
          qrCodeUpdatedAt: null,
        }),
        disconnectSession: async () => undefined,
      },
      async () => true,
    )

    expect((await useCase.connect(makeAccess())).isValid).toBe(false)
    expect(saved.status).toBe("disconnected")
  })

  it("promotes connecting session to connected during polling when getQrCode returns 404 and getSession is connected", async () => {
    let saved = makeConnection({
      status: "connecting",
      qrCode: "2@qr",
      qrCodeImage: "data:image/png;base64,abc",
    })
    const useCase = new WhatsAppStudioConnectionUseCase(
      {
        findConnectionByTeamId: async () => saved,
        upsertConnection: async () => saved,
        updateConnectionBySessionId: async (_sessionId, data) => {
          saved = makeConnection({ ...saved, ...data })
          return saved
        },
      },
      {
        createSession: async () => undefined,
        reconnectSession: async () => undefined,
        getQrCode: async () => {
          throw new DApiProviderError("QR code not available", 404)
        },
        getSession: async () => ({
          sessionId: saved.sessionId,
          status: "connected",
          phoneNumber: "5511999999999",
          displayName: "Corretor Studio",
        }),
        disconnectSession: async () => undefined,
      },
      async () => true,
      undefined,
      async () => false,
      async () => ({ canRequest: false, canView: false }),
    )

    const result = (await useCase.getConnection(makeAccess())).result as {
      connection: { status: string; phoneNumber: string | null; qrCodeImage: string | null }
    }
    expect(result.connection.status).toBe("connected")
    expect(result.connection.phoneNumber).toBe("5511999999999")
    expect(result.connection.qrCodeImage).toBeNull()
  })
})
