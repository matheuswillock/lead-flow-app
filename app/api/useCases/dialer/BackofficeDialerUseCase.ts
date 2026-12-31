import { dialerRadarEvaluatorService } from "@/app/api/services/dialer/DialerRadarEvaluatorService"
import type { IDialerRadarEvaluatorService } from "@/app/api/services/dialer/IDialerRadarEvaluatorService"
import { Output } from "@/lib/output"
import {
  hashDialerWebhookSecret,
  maskDialerSecret,
} from "@/lib/dialer-provider/credential-cipher"
import {
  DialerProviderError,
  sanitizeDialerErrorMessage,
} from "@/lib/dialer-provider/error-sanitizer"
import {
  broadcastDialerEventToTargets,
  type DialerRealtimeEvent,
} from "@/lib/dialer-provider/realtime-broadcast"
import type { DialerLicenseSeatStatus } from "@/lib/dialer-provider/types"
import {
  dialerRepository,
} from "@/app/api/infra/data/repositories/dialer/DialerRepository"
import type {
  DialerLicenseSeatRecord,
  DialerProviderAccountRecord,
  DialerTeamConfigRecord,
  IDialerRepository,
} from "@/app/api/infra/data/repositories/dialer/IDialerRepository"
import {
  dialerProviderRuntimeService,
} from "@/app/api/services/dialer/DialerProviderRuntimeService"
import type { IDialerProviderRuntimeService } from "@/app/api/services/dialer/IDialerProviderRuntimeService"
import type {
  AssignDialerSeatInput,
  IBackofficeDialerUseCase,
  RevokeDialerSeatInput,
  ToggleDialerTeamInput,
  UpsertDialerAccountInput,
  UpsertDialerTeamConfigInput,
} from "./IBackofficeDialerUseCase"

type BroadcastFn = (event: DialerRealtimeEvent) => Promise<void>

function toPublicAccountDto(account: DialerProviderAccountRecord) {
  return {
    id: account.id,
    providerKey: account.providerKey,
    accountLabel: account.accountLabel,
    subdomain: account.subdomain,
    sipDomain: account.sipDomain,
    sipWssUrl: account.sipWssUrl,
    hasMasterToken: Boolean(account.encryptedMasterToken),
    hasWebhookSecret: Boolean(account.webhookSecretHash),
    isActive: account.isActive,
    maxSeats: account.maxSeats,
    maxCampaigns: account.maxCampaigns,
    updatedAt: account.updatedAt.toISOString(),
  }
}

function toPublicSeatDto(seat: DialerLicenseSeatRecord) {
  return {
    id: seat.id,
    providerAccountId: seat.providerAccountId,
    externalAgentId: seat.externalAgentId,
    telephonyId: seat.telephonyId,
    extensionNumber: seat.extensionNumber,
    hasExtensionPassword: Boolean(seat.encryptedExtensionPassword),
    status: seat.status,
    assignedTeamId: seat.assignedTeamId,
    assignedProfileId: seat.assignedProfileId,
    assignedAt: seat.assignedAt?.toISOString() ?? null,
    revokedAt: seat.revokedAt?.toISOString() ?? null,
  }
}

function toPublicTeamConfigDto(config: DialerTeamConfigRecord) {
  return {
    id: config.id,
    teamId: config.teamId,
    providerAccountId: config.providerAccountId,
    externalTeamId: config.externalTeamId,
    hasSupervisorToken: Boolean(config.encryptedSupervisorToken),
    hasAgentServiceToken: Boolean(config.encryptedAgentServiceToken),
    externalCampaignIds: config.externalCampaignIds,
    displayName: config.displayName,
    isEnabled: config.isEnabled,
    updatedAt: config.updatedAt.toISOString(),
  }
}

function extractErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof DialerProviderError) {
    return error.publicMessage
  }
  return sanitizeDialerErrorMessage(error instanceof Error ? error.message : null) || fallback
}

export class BackofficeDialerUseCase implements IBackofficeDialerUseCase {
  constructor(
    private readonly repository: IDialerRepository = dialerRepository,
    private readonly runtime: IDialerProviderRuntimeService = dialerProviderRuntimeService,
    private readonly broadcast: BroadcastFn = broadcastDialerEventToTargets,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async getOverview(): Promise<Output> {
    try {
      const [accounts, seatCounts, teamConfigs] = await Promise.all([
        this.repository.listProviderAccounts(),
        this.repository.countSeatsByStatus(),
        this.repository.listTeamConfigs(),
      ])

      const webhookHealth = await Promise.all(
        accounts
          .filter((account) => account.isActive)
          .map(async (account) => {
            try {
              const provider = this.runtime.getProvider(account.providerKey)
              const webhooks = await provider.listWebhooks(
                this.runtime.buildAccountCredentials(account),
              )
              const inactiveCount = webhooks.filter((hook) => !hook.active).length
              return {
                providerAccountId: account.id,
                totalWebhooks: webhooks.length,
                inactiveWebhooks: inactiveCount,
                hasInactiveWebhooks: inactiveCount > 0,
                ok: true,
              }
            } catch (error) {
              console.error("[BackofficeDialerUseCase.getOverview] webhook health failed", {
                providerAccountId: account.id,
                error: error instanceof Error ? error.message : String(error),
              })
              return {
                providerAccountId: account.id,
                totalWebhooks: 0,
                inactiveWebhooks: 0,
                hasInactiveWebhooks: false,
                ok: false,
              }
            }
          }),
      )

      const hasInactiveWebhooks = webhookHealth.some((entry) => entry.hasInactiveWebhooks)

      return new Output(true, [], [], {
        accounts: accounts.map(toPublicAccountDto),
        seatCounts,
        teamConfigs: teamConfigs.map(toPublicTeamConfigDto),
        webhookHealth,
        hasInactiveWebhooks,
      })
    } catch (error) {
      console.error("[BackofficeDialerUseCase.getOverview]", error)
      return new Output(false, [], ["Erro ao carregar visão geral da discadora."], null)
    }
  }

  async listProviderAccounts(): Promise<Output> {
    try {
      const accounts = await this.repository.listProviderAccounts()
      return new Output(true, [], [], accounts.map(toPublicAccountDto))
    } catch (error) {
      console.error("[BackofficeDialerUseCase.listProviderAccounts]", error)
      return new Output(false, [], ["Erro ao listar contas da discadora."], null)
    }
  }

  async upsertProviderAccount(input: UpsertDialerAccountInput): Promise<Output> {
    try {
      const provider = this.runtime.getProvider(input.providerKey)
      const health = await provider.checkAccountHealth({
        providerKey: input.providerKey,
        subdomain: input.subdomain,
        sipDomain: input.sipDomain,
        sipWssUrl: input.sipWssUrl ?? null,
        masterToken: input.masterToken,
      })

      if (!health.ok) {
        return new Output(false, [], ["Não foi possível validar a conta na discadora."], null)
      }

      const encryptedToken = this.runtime.encryptSecret(input.masterToken.trim())
      const webhookSecretHash =
        typeof input.webhookSecret === "string" && input.webhookSecret.trim().length > 0
          ? hashDialerWebhookSecret(input.webhookSecret)
          : undefined

      const saved = await this.repository.upsertProviderAccount({
        providerKey: input.providerKey,
        accountLabel: input.accountLabel,
        subdomain: input.subdomain,
        sipDomain: input.sipDomain,
        sipWssUrl: input.sipWssUrl ?? null,
        encryptedMasterToken: encryptedToken.valueCiphertext,
        encryptionKeyId: encryptedToken.keyId,
        webhookSecretHash,
        isActive: input.isActive ?? true,
        maxSeats: input.maxSeats ?? health.maxAgentsLogin ?? 0,
        maxCampaigns: input.maxCampaigns ?? 0,
      })

      await this.repository.createAuditLog({
        providerAccountId: saved.id,
        actorProfileId: input.actorProfileId,
        action: "PROVIDER_ACCOUNT_UPSERTED",
        metadata: {
          providerKey: saved.providerKey,
          subdomain: saved.subdomain,
          maskedToken: maskDialerSecret(input.masterToken),
          hasWebhookSecret: Boolean(saved.webhookSecretHash),
        },
      })

      return new Output(
        true,
        ["Conta da discadora configurada com sucesso."],
        [],
        toPublicAccountDto(saved),
      )
    } catch (error) {
      console.error("[BackofficeDialerUseCase.upsertProviderAccount]", error)
      return new Output(
        false,
        [],
        [extractErrorMessage(error, "Erro ao configurar conta da discadora.")],
        null,
      )
    }
  }

  async syncPoolFromProvider(accountId: string, actorProfileId: string): Promise<Output> {
    try {
      const account = await this.repository.findProviderAccountById(accountId)
      if (!account) {
        return new Output(false, [], ["Conta da discadora não encontrada."], null)
      }

      const provider = this.runtime.getProvider(account.providerKey)
      const users = await provider.listExternalUsers(this.runtime.buildAccountCredentials(account))
      const eligible = users.filter(
        (user) =>
          user.active &&
          user.externalAgentId > 0 &&
          (Boolean(user.extensionNumber) || Boolean(user.telephonyId)),
      )

      let syncedCount = 0
      for (const user of eligible) {
        const encryptedPassword = user.extensionPassword
          ? this.runtime.encryptSecret(user.extensionPassword)
          : null

        await this.repository.upsertExternalSeatFromSync({
          providerAccountId: account.id,
          externalAgentId: user.externalAgentId,
          telephonyId: user.telephonyId,
          extensionNumber: user.extensionNumber,
          encryptedExtensionPassword: encryptedPassword?.valueCiphertext ?? null,
          encryptionKeyId: encryptedPassword?.keyId ?? account.encryptionKeyId,
        })
        syncedCount += 1
      }

      const seatCounts = await this.repository.countSeatsByStatus(account.id)
      await this.repository.createAuditLog({
        providerAccountId: account.id,
        actorProfileId,
        action: "POOL_SYNCED",
        metadata: { totalExternalUsers: users.length, syncedCount },
      })

      return new Output(
        true,
        ["Pool de licenças sincronizado com sucesso."],
        [],
        { syncedCount, totalExternalUsers: users.length, seatCounts },
      )
    } catch (error) {
      console.error("[BackofficeDialerUseCase.syncPoolFromProvider]", error)
      return new Output(
        false,
        [],
        [extractErrorMessage(error, "Erro ao sincronizar pool de licenças da discadora.")],
        null,
      )
    }
  }

  async listTeamConfigs(): Promise<Output> {
    try {
      const configs = await this.repository.listTeamConfigs()
      return new Output(true, [], [], configs.map(toPublicTeamConfigDto))
    } catch (error) {
      console.error("[BackofficeDialerUseCase.listTeamConfigs]", error)
      return new Output(false, [], ["Erro ao listar configurações de times."], null)
    }
  }

  async upsertTeamConfig(input: UpsertDialerTeamConfigInput): Promise<Output> {
    try {
      const [account, exists] = await Promise.all([
        this.repository.findProviderAccountById(input.providerAccountId),
        this.repository.teamExists(input.teamId),
      ])

      if (!account) {
        return new Output(false, [], ["Conta da discadora não encontrada."], null)
      }
      if (!exists) {
        return new Output(false, [], ["Time não encontrado."], null)
      }

      const encryptedSupervisor = this.runtime.encryptSecret(input.supervisorToken.trim())
      const encryptedAgent = this.runtime.encryptSecret(input.agentServiceToken.trim())
      const uniqueCampaignIds = Array.from(new Set(input.externalCampaignIds))

      const saved = await this.repository.upsertTeamConfig({
        teamId: input.teamId,
        providerAccountId: account.id,
        externalTeamId: input.externalTeamId,
        encryptedSupervisorToken: encryptedSupervisor.valueCiphertext,
        encryptedAgentServiceToken: encryptedAgent.valueCiphertext,
        encryptionKeyId: encryptedSupervisor.keyId,
        externalCampaignIds: uniqueCampaignIds,
        displayName: input.displayName ?? null,
        isEnabled: input.isEnabled ?? true,
      })

      await this.repository.createAuditLog({
        providerAccountId: account.id,
        teamId: input.teamId,
        actorProfileId: input.actorProfileId,
        action: "TEAM_CONFIG_UPSERTED",
        metadata: {
          externalTeamId: saved.externalTeamId,
          campaignCount: saved.externalCampaignIds.length,
          isEnabled: saved.isEnabled,
        },
      })

      return new Output(
        true,
        ["Configuração do time salva com sucesso."],
        [],
        toPublicTeamConfigDto(saved),
      )
    } catch (error) {
      console.error("[BackofficeDialerUseCase.upsertTeamConfig]", error)
      return new Output(false, [], ["Erro ao salvar configuração do time na discadora."], null)
    }
  }

  async toggleTeamDialer(input: ToggleDialerTeamInput): Promise<Output> {
    try {
      const existing = await this.repository.findTeamConfigByTeamId(input.teamId)
      if (!existing) {
        return new Output(false, [], ["Configuração de discadora do time não encontrada."], null)
      }

      const updated = await this.repository.setTeamConfigEnabled(input.teamId, input.isEnabled)
      await this.repository.createAuditLog({
        providerAccountId: updated.providerAccountId,
        teamId: updated.teamId,
        actorProfileId: input.actorProfileId,
        action: input.isEnabled ? "TEAM_DIALER_ENABLED" : "TEAM_DIALER_DISABLED",
        metadata: { isEnabled: input.isEnabled },
      })

      await this.broadcast({
        type: "team_dialer_toggled",
        teamId: updated.teamId,
        externalAgentId: null,
        reason: input.isEnabled ? "enabled" : "disabled",
        occurredAt: this.now().toISOString(),
      })

      return new Output(
        true,
        [input.isEnabled ? "Discadora ativada para o time." : "Discadora desativada para o time."],
        [],
        toPublicTeamConfigDto(updated),
      )
    } catch (error) {
      console.error("[BackofficeDialerUseCase.toggleTeamDialer]", error)
      return new Output(false, [], ["Erro ao alterar status da discadora do time."], null)
    }
  }

  async listSeats(filters?: {
    providerAccountId?: string
    teamId?: string
    status?: DialerLicenseSeatStatus
  }): Promise<Output> {
    try {
      const seats = await this.repository.listSeats(filters)
      return new Output(true, [], [], seats.map(toPublicSeatDto))
    } catch (error) {
      console.error("[BackofficeDialerUseCase.listSeats]", error)
      return new Output(false, [], ["Erro ao listar licenças da discadora."], null)
    }
  }

  async assignSeat(input: AssignDialerSeatInput): Promise<Output> {
    try {
      const [seat, teamConfig, isMember] = await Promise.all([
        this.repository.findSeatById(input.seatId),
        this.repository.findTeamConfigByTeamId(input.teamId),
        this.repository.isProfileMemberOfTeam(input.teamId, input.profileId),
      ])

      if (!seat) {
        return new Output(false, [], ["Licença não encontrada no pool."], null)
      }
      if (!teamConfig) {
        return new Output(false, [], ["Configure a discadora do time antes de vincular licenças."], null)
      }
      if (!isMember) {
        return new Output(false, [], ["O usuário não pertence ao time informado."], null)
      }
      if (seat.providerAccountId !== teamConfig.providerAccountId) {
        return new Output(false, [], ["A licença não pertence à conta configurada para este time."], null)
      }

      const claimed = await this.repository.claimAvailableSeatAtomic({
        seatId: seat.id,
        teamId: input.teamId,
        profileId: input.profileId,
        now: this.now(),
      })

      if (!claimed) {
        return new Output(false, [], ["Esta licença não está mais disponível no pool."], null)
      }

      const account = await this.repository.findProviderAccountById(seat.providerAccountId)
      if (account) {
        const provider = this.runtime.getProvider(account.providerKey)
        const credentials = this.runtime.buildAccountCredentials(account)
        await provider.setWebExtensionEnabled(credentials, seat.externalAgentId, true)
        for (const campaignId of teamConfig.externalCampaignIds) {
          await provider.assignAgentToCampaign(credentials, campaignId, seat.externalAgentId)
        }
      }

      await this.repository.createAuditLog({
        providerAccountId: seat.providerAccountId,
        teamId: input.teamId,
        actorProfileId: input.actorProfileId,
        targetProfileId: input.profileId,
        seatId: seat.id,
        action: "SEAT_ASSIGNED",
        metadata: {
          externalAgentId: seat.externalAgentId,
          campaignIds: teamConfig.externalCampaignIds,
        },
      })

      const refreshed = await this.repository.findSeatById(seat.id)
      return new Output(
        true,
        ["Licença vinculada ao operador com sucesso."],
        [],
        refreshed ? toPublicSeatDto(refreshed) : null,
      )
    } catch (error) {
      console.error("[BackofficeDialerUseCase.assignSeat]", error)
      return new Output(
        false,
        [],
        [extractErrorMessage(error, "Erro ao vincular licença da discadora.")],
        null,
      )
    }
  }

  async revokeSeat(input: RevokeDialerSeatInput): Promise<Output> {
    try {
      const seat = await this.repository.findSeatById(input.seatId)
      if (!seat) {
        return new Output(false, [], ["Licença não encontrada."], null)
      }

      const previousTeamId = seat.assignedTeamId
      const previousProfileId = seat.assignedProfileId
      const account = await this.repository.findProviderAccountById(seat.providerAccountId)
      const teamConfig = previousTeamId
        ? await this.repository.findTeamConfigByTeamId(previousTeamId)
        : null

      if (account) {
        const provider = this.runtime.getProvider(account.providerKey)
        const credentials = this.runtime.buildAccountCredentials(account)
        try {
          await provider.forceAgentLogout(credentials, seat.externalAgentId)
        } catch (logoutError) {
          console.warn("[BackofficeDialerUseCase.revokeSeat] force logout warning", {
            seatId: seat.id,
            error: logoutError instanceof Error ? logoutError.message : String(logoutError),
          })
        }

        if (teamConfig) {
          for (const campaignId of teamConfig.externalCampaignIds) {
            try {
              await provider.removeAgentFromCampaign(
                credentials,
                campaignId,
                seat.externalAgentId,
              )
            } catch (removeError) {
              console.warn("[BackofficeDialerUseCase.revokeSeat] remove campaign warning", {
                seatId: seat.id,
                campaignId,
                error: removeError instanceof Error ? removeError.message : String(removeError),
              })
            }
          }
        }
      }

      const nextStatus = input.returnToPool ? "AVAILABLE" : "REVOKED"
      const updated = await this.repository.releaseOrRevokeSeat({
        seatId: seat.id,
        nextStatus,
        now: this.now(),
      })

      await this.repository.createAuditLog({
        providerAccountId: seat.providerAccountId,
        teamId: previousTeamId,
        actorProfileId: input.actorProfileId,
        targetProfileId: previousProfileId,
        seatId: seat.id,
        action: input.returnToPool ? "SEAT_RELEASED_TO_POOL" : "SEAT_REVOKED",
        metadata: {
          externalAgentId: seat.externalAgentId,
          reason: input.reason ?? null,
        },
      })

      if (previousTeamId) {
        await this.broadcast({
          type: "seat_revoked",
          teamId: previousTeamId,
          externalAgentId: seat.externalAgentId,
          reason: input.reason ?? "access_revoked",
          occurredAt: this.now().toISOString(),
        })
      }

      return new Output(
        true,
        [
          input.returnToPool
            ? "Sessão derrubada e licença devolvida ao pool."
            : "Acesso do operador derrubado e licença revogada.",
        ],
        [],
        toPublicSeatDto(updated),
      )
    } catch (error) {
      console.error("[BackofficeDialerUseCase.revokeSeat]", error)
      return new Output(
        false,
        [],
        [extractErrorMessage(error, "Erro ao derrubar acesso da discadora.")],
        null,
      )
    }
  }

  async getCrossTeamMatrix(
    evaluator: IDialerRadarEvaluatorService = dialerRadarEvaluatorService,
  ): Promise<Output> {
    try {
      const now = this.now()
      const from = new Date(now)
      from.setDate(from.getDate() - 6)
      from.setHours(0, 0, 0, 0)

      const configs = await this.repository.listTeamConfigs()
      const rows = await Promise.all(
        configs.map(async (config) => {
          const [stats, rawRules, agentMetrics, seats] = await Promise.all([
            this.repository.getTeamCallOverviewStats(config.teamId, from, now),
            this.repository.getRadarRuleSet(config.teamId),
            this.repository.listAgentMetricsFromCallLogs(config.teamId, from, now),
            this.repository.listSeats({ teamId: config.teamId, status: "ASSIGNED" }),
          ])

          const rules = evaluator.normalizeRules(rawRules)
          const alerts = evaluator.evaluate(
            agentMetrics.map((m) => ({ ...m, liveStatus: null })),
            rules,
            7,
          )
          const criticalAlerts = alerts.filter((a) => a.severity === "critical").length
          const warningAlerts = alerts.filter((a) => a.severity === "warning").length
          const verdict = !config.isEnabled
            ? "DISABLED"
            : criticalAlerts > 0
              ? "CRITICAL"
              : warningAlerts > 0
                ? "ATTENTION"
                : "HEALTHY"

          return {
            teamId: config.teamId,
            displayName: config.displayName ?? `Time ${config.externalTeamId}`,
            externalTeamId: config.externalTeamId,
            isEnabled: config.isEnabled,
            assignedSeats: seats.length,
            campaignsCount: config.externalCampaignIds.length,
            totalCalls: stats.totalCalls,
            connectedCalls: stats.connectedCalls,
            dmcCalls: stats.dmcCalls,
            conversionCalls: stats.conversionCalls,
            criticalAlerts,
            warningAlerts,
            verdict,
          }
        }),
      )

      return new Output(true, [], [], {
        from: from.toISOString(),
        to: now.toISOString(),
        items: rows,
      })
    } catch (error) {
      console.error("[BackofficeDialerUseCase.getCrossTeamMatrix]", error)
      return new Output(
        false,
        [],
        [extractErrorMessage(error, "Erro ao gerar matriz comparativa da discadora.")],
        null,
      )
    }
  }
}

export const backofficeDialerUseCase = new BackofficeDialerUseCase()
