import { Output } from "@/lib/output"
import { teamHasProductFeature } from "@/lib/billing/team-has-product-feature"
import { dialerRepository } from "@/app/api/infra/data/repositories/dialer/DialerRepository"
import type { IDialerRepository } from "@/app/api/infra/data/repositories/dialer/IDialerRepository"
import { dialerProviderRuntimeService } from "@/app/api/services/dialer/DialerProviderRuntimeService"
import type { IDialerProviderRuntimeService } from "@/app/api/services/dialer/IDialerProviderRuntimeService"
import { dialerTenantScopeGuard } from "@/app/api/services/dialer/DialerTenantScopeGuard"
import type { IDialerTenantScopeGuard } from "@/app/api/services/dialer/IDialerTenantScopeGuard"
import type {
  IProvisionDialerAccessUseCase,
  ProvisionDialerAccessInput,
} from "./IProvisionDialerAccessUseCase"

type HasFeatureFn = (teamId: string) => Promise<boolean>

export class ProvisionDialerAccessUseCase implements IProvisionDialerAccessUseCase {
  constructor(
    private readonly repository: IDialerRepository = dialerRepository,
    private readonly runtime: IDialerProviderRuntimeService = dialerProviderRuntimeService,
    private readonly scopeGuard: IDialerTenantScopeGuard = dialerTenantScopeGuard,
    private readonly hasFeature: HasFeatureFn = (teamId) =>
      teamHasProductFeature(teamId, "discador", "discador"),
    private readonly now: () => Date = () => new Date(),
  ) {}

  async provisionForTeamMember(input: ProvisionDialerAccessInput): Promise<Output> {
    try {
      const [config, hasFeatureAccess] = await Promise.all([
        this.repository.findTeamConfigByTeamId(input.teamId),
        this.hasFeature(input.teamId),
      ])

      const gate = this.scopeGuard.assertTeamEnabled({
        config,
        hasFeatureAccess,
      })

      if (!gate.allowed || !config) {
        return new Output(true, [], [], {
          provisioned: false,
          status: "skipped",
          reason: gate.reason ?? "discadora não habilitada para o time",
        })
      }

      const existingSeat = await this.repository.findAssignedSeatByProfile(
        input.teamId,
        input.profileId,
      )
      if (existingSeat) {
        return new Output(true, ["Operador já possui licença ativa na discadora."], [], {
          provisioned: true,
          status: "already_assigned",
          seatId: existingSeat.id,
        })
      }

      if (config.externalCampaignIds.length === 0) {
        await this.repository.createAuditLog({
          providerAccountId: config.providerAccountId,
          teamId: input.teamId,
          actorProfileId: input.actorProfileId ?? null,
          targetProfileId: input.profileId,
          action: "POOL_CAPACITY_ALERT",
          metadata: { reason: "no_campaign_configured", trigger: input.reason },
        })
        return new Output(true, [], [], {
          provisioned: false,
          status: "capacity_alert",
          reason: "no_campaign_configured",
        })
      }

      const availableSeat = await this.repository.findFirstAvailableSeat(config.providerAccountId)
      if (!availableSeat) {
        await this.repository.createAuditLog({
          providerAccountId: config.providerAccountId,
          teamId: input.teamId,
          actorProfileId: input.actorProfileId ?? null,
          targetProfileId: input.profileId,
          action: "POOL_CAPACITY_ALERT",
          metadata: { reason: "no_available_seat", trigger: input.reason },
        })
        return new Output(true, [], [], {
          provisioned: false,
          status: "capacity_alert",
          reason: "no_available_seat",
        })
      }

      const claimed = await this.repository.claimAvailableSeatAtomic({
        seatId: availableSeat.id,
        teamId: input.teamId,
        profileId: input.profileId,
        now: this.now(),
      })

      if (!claimed) {
        await this.repository.createAuditLog({
          providerAccountId: config.providerAccountId,
          teamId: input.teamId,
          actorProfileId: input.actorProfileId ?? null,
          targetProfileId: input.profileId,
          action: "POOL_CAPACITY_ALERT",
          metadata: { reason: "seat_claim_race", trigger: input.reason },
        })
        return new Output(true, [], [], {
          provisioned: false,
          status: "capacity_alert",
          reason: "seat_claim_race",
        })
      }

      const account = await this.repository.findProviderAccountById(config.providerAccountId)
      if (account) {
        const provider = this.runtime.getProvider(account.providerKey)
        const credentials = this.runtime.buildAccountCredentials(account)
        await provider.setWebExtensionEnabled(credentials, availableSeat.externalAgentId, true)
        for (const campaignId of config.externalCampaignIds) {
          await provider.assignAgentToCampaign(
            credentials,
            campaignId,
            availableSeat.externalAgentId,
          )
        }
      }

      await this.repository.createAuditLog({
        providerAccountId: config.providerAccountId,
        teamId: input.teamId,
        actorProfileId: input.actorProfileId ?? null,
        targetProfileId: input.profileId,
        seatId: availableSeat.id,
        action: "AUTO_PROVISIONED",
        metadata: {
          trigger: input.reason,
          externalAgentId: availableSeat.externalAgentId,
          campaignIds: config.externalCampaignIds,
        },
      })

      return new Output(true, ["Licença da discadora provisionada automaticamente."], [], {
        provisioned: true,
        status: "assigned",
        seatId: availableSeat.id,
      })
    } catch (error) {
      console.error("[ProvisionDialerAccessUseCase.provisionForTeamMember]", error)
      return new Output(
        false,
        [],
        ["Erro ao provisionar acesso automático na discadora."],
        null,
      )
    }
  }
}

export const provisionDialerAccessUseCase = new ProvisionDialerAccessUseCase()
