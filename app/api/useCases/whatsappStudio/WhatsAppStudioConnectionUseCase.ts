import { randomBytes } from "node:crypto"
import type { WhatsAppStudioConnectionStatus } from "@prisma/client"
import { Output } from "@/lib/output"
import type { TeamAccess } from "@/app/api/v1/utils/teamAccess"
import { canManageWhatsAppConnection } from "@/lib/whatsapp-studio/access"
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
    > = whatsAppStudioRepository,
    private readonly provider: Pick<
      IDApiWhatsAppProvider,
      "createSession" | "getQrCode" | "disconnectSession"
    > = dApiWhatsAppProvider,
    private readonly hasTeamAddonAccess: (teamId: string) => Promise<boolean> = (teamId) =>
      new FeatureAccessService(new FeatureAccessRepository()).hasTeamFeatureAccess({
        teamId,
        featureSlug: FEATURE_SLUGS.WHATSAPP,
      }),
    private readonly buildWebhookUrl: (token: string) => string = (token) =>
      getFullUrl(`/api/webhooks/whatsapp/dapi/${token}`),
  ) {}

  async getConnection(access: TeamAccess): Promise<Output> {
    const hasAddonAccess = await this.hasTeamAddonAccess(access.teamId)
    const canManage = canManageWhatsAppConnection(access)
    const connection = hasAddonAccess
      ? await this.repository.findConnectionByTeamId(access.teamId)
      : null

    return new Output(true, [], [], {
      hasAddonAccess,
      canManage,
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
      await this.provider.createSession({ sessionId, webhookUrl })
      const qr = await this.provider.getQrCode(sessionId)
      const status = mapProviderStatus(qr.status)

      const saved = await this.repository.upsertConnection({
        teamId: access.teamId,
        sessionId,
        webhookToken,
        status,
        isEnabled: existing?.isEnabled ?? true,
        qrCode: qr.qrCode,
        qrCodeImage: qr.qrCodeImage,
        createdByProfileId: access.profileId,
      })

      return new Output(true, ["QR Code gerado com sucesso"], [], {
        hasAddonAccess: true,
        canManage: true,
        connection: toConnectionDto(saved, true),
      })
    } catch (error) {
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
