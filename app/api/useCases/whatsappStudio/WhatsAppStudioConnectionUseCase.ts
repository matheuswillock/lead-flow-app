import { randomBytes } from "node:crypto"
import type { WhatsAppStudioConnectionStatus } from "@prisma/client"
import { Output } from "@/lib/output"
import type { TeamAccess } from "@/app/api/v1/utils/teamAccess"
import { canManageWhatsAppConnection } from "@/lib/whatsapp-studio/access"
import {
  WHATSAPP_STUDIO_MONTHLY_PRICE,
  resolveAllowedAddonCycles,
} from "@/lib/whatsapp-studio/addon-cycles"
import { isAudioRecordingEnabled } from "@/lib/whatsapp-studio/audio-recording"
import {
  canUserRequestAudioTranscription,
  isAudioTranscriptionEnabledForTeam,
} from "@/lib/whatsapp-studio/audio-transcription"
import { getFullUrl } from "@/lib/utils/app-url"
import { FEATURE_SLUGS } from "@/lib/features/feature-slugs"
import { FeatureAccessRepository } from "@/app/api/infra/data/repositories/featureAccess/FeatureAccessRepository"
import { FeatureAccessService } from "@/app/api/services/featureAccess/FeatureAccessService"
import type {
  IWhatsAppStudioRepository,
  TeamWhatsAppConnectionRecord,
} from "@/app/api/infra/data/repositories/whatsappStudio/IWhatsAppStudioRepository"
import { whatsAppStudioRepository } from "@/app/api/infra/data/repositories/whatsappStudio/WhatsAppStudioRepository"
import type { IDApiWhatsAppProvider } from "@/app/api/services/whatsappStudio/provider/IDApiWhatsAppProvider"
import {
  DApiProviderError,
  dApiWhatsAppProvider,
} from "@/app/api/services/whatsappStudio/provider/DApiWhatsAppProvider"

export interface TeamWhatsAppConnectionDto {
  id: string
  teamId: string
  status: WhatsAppStudioConnectionStatus
  isEnabled: boolean
  phoneNumber: string | null
  displayName: string | null
  qrCode: string | null
  qrCodeImage: string | null
  connectedAt: string | null
  disconnectedReason: string | null
}

function toConnectionDto(
  record: TeamWhatsAppConnectionRecord | null,
  includeQr: boolean,
): TeamWhatsAppConnectionDto | null {
  if (!record) return null
  return {
    id: record.id,
    teamId: record.teamId,
    status: record.status,
    isEnabled: record.isEnabled,
    phoneNumber: record.phoneNumber,
    displayName: record.displayName,
    qrCode: includeQr ? record.qrCode : null,
    qrCodeImage: includeQr ? record.qrCodeImage : null,
    connectedAt: record.connectedAt ? record.connectedAt.toISOString() : null,
    disconnectedReason: record.disconnectedReason,
  }
}

function mapProviderStatus(rawStatus: string): WhatsAppStudioConnectionStatus {
  switch (rawStatus) {
    case "connected":
    case "open":
      return "connected"
    case "logged_out":
      return "logged_out"
    case "qrcode_timeout":
      return "qrcode_timeout"
    case "disconnected":
    case "close":
      return "disconnected"
    default:
      return "connecting"
  }
}

export function buildTeamSessionId(teamId: string): string {
  return `team-${teamId}`
}

export class WhatsAppStudioConnectionUseCase {
  constructor(
    private readonly repository: Pick<
      IWhatsAppStudioRepository,
      "findConnectionByTeamId" | "upsertConnection" | "updateConnectionBySessionId"
    > &
      Partial<
        Pick<
          IWhatsAppStudioRepository,
          "findActiveWhatsAppAddonProduct" | "findMasterSubscriptionCycle"
        >
      > = whatsAppStudioRepository,
    private readonly provider: Pick<
      IDApiWhatsAppProvider,
      "createSession" | "reconnectSession" | "getQrCode" | "disconnectSession"
    > &
      Partial<Pick<IDApiWhatsAppProvider, "getSession">> = dApiWhatsAppProvider,
    private readonly hasTeamAddonAccess: (teamId: string) => Promise<boolean> = (teamId) =>
      new FeatureAccessService(new FeatureAccessRepository()).hasTeamFeatureAccess({
        teamId,
        featureSlug: FEATURE_SLUGS.WHATSAPP,
      }),
    private readonly buildWebhookUrl: (token: string) => string = (token) =>
      getFullUrl(`/api/webhooks/whatsapp/dapi/${token}`),
    private readonly audioRecordingEnabledForTeam: (teamId: string) => Promise<boolean> = async (
      teamId,
    ) => {
      const config = await whatsAppStudioRepository.getBackofficeDapiConfig()
      if (!config) return false
      const hasWhatsAppBetaAccess = await new FeatureAccessService(
        new FeatureAccessRepository(),
      ).hasTeamBetaFeatureAccess({
        teamId,
        featureSlug: FEATURE_SLUGS.WHATSAPP,
      })
      return isAudioRecordingEnabled(config, teamId, { hasWhatsAppBetaAccess })
    },
    private readonly audioTranscriptionFeaturesForAccess: (
      teamId: string,
      profileId: string,
    ) => Promise<{ canRequest: boolean; canView: boolean }> = async (teamId, profileId) => {
      const config = await whatsAppStudioRepository.getBackofficeDapiConfig()
      if (!config) return { canRequest: false, canView: false }
      return {
        canRequest: canUserRequestAudioTranscription(config, { teamId, profileId }),
        canView: isAudioTranscriptionEnabledForTeam(config, teamId),
      }
    },
  ) {}

  async getConnection(access: TeamAccess): Promise<Output> {
    const hasAddonAccess = await this.hasTeamAddonAccess(access.teamId)
    const canManage = canManageWhatsAppConnection(access)
    let connection = hasAddonAccess
      ? await this.repository.findConnectionByTeamId(access.teamId)
      : null
    if (canManage && connection?.status === "connecting") {
      const activeConnection = connection
      try {
        const qr = await this.provider.getQrCode(activeConnection.sessionId)
        const latest = await this.repository.findConnectionByTeamId(access.teamId)
        if (latest?.status === "connecting") {
          const providerStatus = mapProviderStatus(qr.status)
          if (providerStatus === "connected") {
            const session = await this.provider.getSession?.(latest.sessionId).catch(() => null)
            connection = await this.repository.updateConnectionBySessionId(latest.sessionId, {
              status: "connected",
              ...(session?.phoneNumber ? { phoneNumber: session.phoneNumber } : {}),
              ...(session?.displayName ? { displayName: session.displayName } : {}),
              qrCode: null,
              qrCodeImage: null,
              connectedAt: latest.connectedAt ?? new Date(),
              disconnectedReason: null,
            })
          } else if (qr.qrCodeImage && qr.qrCodeImage !== latest.qrCodeImage) {
            connection = await this.repository.updateConnectionBySessionId(latest.sessionId, {
              qrCode: qr.qrCode,
              qrCodeImage: qr.qrCodeImage,
            })
          } else {
            connection = latest
          }
        } else {
          connection = latest
        }
      } catch (error) {
        if (error instanceof DApiProviderError && error.statusCode === 404) {
          const session = await this.provider.getSession?.(activeConnection.sessionId).catch(() => null)
          if (session && mapProviderStatus(session.status) === "connected") {
            connection = await this.repository.updateConnectionBySessionId(activeConnection.sessionId, {
              status: "connected",
              ...(session.phoneNumber ? { phoneNumber: session.phoneNumber } : {}),
              ...(session.displayName ? { displayName: session.displayName } : {}),
              qrCode: null,
              qrCodeImage: null,
              connectedAt: activeConnection.connectedAt ?? new Date(),
              disconnectedReason: null,
            })
          }
        } else {
          console.error("[WhatsAppStudioConnectionUseCase.getConnection] QR refresh failed", error)
        }
      }
    }

    const transcriptionFeatures = await this.audioTranscriptionFeaturesForAccess(
      access.teamId,
      access.profileId,
    )

    let addonOffer:
      | {
          monthlyPrice: number
          currentSubscriptionCycle: string | null
          allowedCycles: ReturnType<typeof resolveAllowedAddonCycles>
        }
      | undefined

    if (!hasAddonAccess) {
      const [currentSubscriptionCycle, product] = await Promise.all([
        this.repository.findMasterSubscriptionCycle?.(access.teamId) ?? Promise.resolve(null),
        this.repository.findActiveWhatsAppAddonProduct?.() ?? Promise.resolve(null),
      ])
      const monthlyPrice =
        product && Number(product.priceMonthly) > 0
          ? Number(product.priceMonthly)
          : WHATSAPP_STUDIO_MONTHLY_PRICE
      addonOffer = {
        monthlyPrice,
        currentSubscriptionCycle,
        allowedCycles: resolveAllowedAddonCycles(currentSubscriptionCycle, monthlyPrice),
      }
    }

    return new Output(true, [], [], {
      hasAddonAccess,
      canManage,
      ...(addonOffer ? { addonOffer } : {}),
      features: {
        audioRecording: await this.audioRecordingEnabledForTeam(access.teamId),
        audioTranscription: transcriptionFeatures.canRequest,
        audioTranscriptionView: transcriptionFeatures.canView,
      },
      connection: toConnectionDto(connection, canManage),
    })
  }

  async connect(access: TeamAccess): Promise<Output> {
    if (!canManageWhatsAppConnection(access)) {
      return new Output(
        false,
        [],
        ["Apenas o Master ou Manager autorizado pode conectar o WhatsApp do time"],
        null,
      )
    }

    const hasAddonAccess = await this.hasTeamAddonAccess(access.teamId)
    if (!hasAddonAccess) {
      return new Output(
        false,
        [],
        ["É necessário contratar o add-on WhatsApp Studio para conectar um número"],
        null,
      )
    }

    const existing = await this.repository.findConnectionByTeamId(access.teamId)
    const sessionId = existing?.sessionId ?? buildTeamSessionId(access.teamId)
    const webhookToken = existing?.webhookToken ?? randomBytes(32).toString("hex")
    const webhookUrl = this.buildWebhookUrl(webhookToken)

    try {
      await this.repository.upsertConnection({
        teamId: access.teamId,
        sessionId,
        webhookToken,
        status: "connecting",
        isEnabled: existing?.isEnabled ?? true,
        qrCode: null,
        qrCodeImage: null,
        createdByProfileId: access.profileId,
      })
      await this.provider.createSession({ sessionId, webhookUrl })
      if (existing && existing.status !== "connecting") {
        await this.provider.reconnectSession(sessionId)
      }
      let qr: Awaited<ReturnType<IDApiWhatsAppProvider["getQrCode"]>> | null = null
      try {
        qr = await this.provider.getQrCode(sessionId)
      } catch (error) {
        if (!(error instanceof DApiProviderError && error.statusCode === 404)) throw error
      }
      const latest = await this.repository.findConnectionByTeamId(access.teamId)
      const saved =
        latest?.status === "connecting" && qr?.qrCodeImage && !latest.qrCodeImage
          ? await this.repository.updateConnectionBySessionId(sessionId, {
              status: mapProviderStatus(qr.status),
              qrCode: qr.qrCode,
              qrCodeImage: qr.qrCodeImage,
            })
          : latest

      return new Output(true, [qr?.qrCodeImage ? "QR Code gerado com sucesso" : "Aguardando QR Code"], [], {
        hasAddonAccess: true,
        canManage: true,
        connection: toConnectionDto(saved, true),
      })
    } catch (error) {
      const latest = await this.repository.findConnectionByTeamId(access.teamId)
      if (latest?.status === "connecting") {
        await this.repository.updateConnectionBySessionId(sessionId, {
          status: existing?.status ?? "disconnected",
          qrCode: null,
          qrCodeImage: null,
        })
      }
      const message =
        error instanceof DApiProviderError
          ? error.message
          : "Não foi possível gerar o QR Code na D-API"
      return new Output(false, [], [message], null)
    }
  }

  async disconnect(access: TeamAccess): Promise<Output> {
    if (!canManageWhatsAppConnection(access)) {
      return new Output(
        false,
        [],
        ["Apenas o Master ou Manager autorizado pode desconectar o WhatsApp do time"],
        null,
      )
    }

    const existing = await this.repository.findConnectionByTeamId(access.teamId)
    if (!existing) {
      return new Output(false, [], ["Nenhuma conexão WhatsApp encontrada para este time"], null)
    }

    try {
      await this.provider.disconnectSession(existing.sessionId)
      const updated = await this.repository.updateConnectionBySessionId(existing.sessionId, {
        status: "disconnected",
        qrCode: null,
        qrCodeImage: null,
        disconnectedReason: "manual_disconnect",
      })

      return new Output(true, ["WhatsApp desconectado com sucesso"], [], {
        hasAddonAccess: true,
        canManage: true,
        connection: toConnectionDto(updated, true),
      })
    } catch (error) {
      const message =
        error instanceof DApiProviderError
          ? error.message
          : "Não foi possível desconectar a sessão na D-API"
      return new Output(false, [], [message], null)
    }
  }

  async toggleEnabled(access: TeamAccess, isEnabled: boolean): Promise<Output> {
    if (!canManageWhatsAppConnection(access)) {
      return new Output(
        false,
        [],
        ["Apenas o Master ou Manager autorizado pode ativar ou desativar o WhatsApp do time"],
        null,
      )
    }

    const existing = await this.repository.findConnectionByTeamId(access.teamId)
    if (!existing) {
      return new Output(false, [], ["Nenhuma conexão WhatsApp encontrada para este time"], null)
    }

    const updated = await this.repository.updateConnectionBySessionId(existing.sessionId, {
      isEnabled,
    })

    return new Output(
      true,
      [isEnabled ? "WhatsApp ativado para o time" : "WhatsApp desativado para o time"],
      [],
      {
        hasAddonAccess: true,
        canManage: true,
        connection: toConnectionDto(updated, true),
      },
    )
  }
}

export const whatsAppStudioConnectionUseCase = new WhatsAppStudioConnectionUseCase()
