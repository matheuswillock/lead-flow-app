import { resolveDialerKillSwitchState } from "@/lib/dialer-provider/feature-kill-switch"
import type {
  DialerLicenseSeatRecord,
  DialerTeamConfigRecord,
} from "@/app/api/infra/data/repositories/dialer/IDialerRepository"
import type {
  DialerTenantScopeCheckResult,
  IDialerTenantScopeGuard,
} from "./IDialerTenantScopeGuard"

export class DialerTenantScopeGuard implements IDialerTenantScopeGuard {
  assertTeamEnabled(input: {
    readonly config: DialerTeamConfigRecord | null
    readonly hasFeatureAccess: boolean
    readonly env?: Readonly<Record<string, string | undefined>>
  }): DialerTenantScopeCheckResult {
    const killSwitch = resolveDialerKillSwitchState({
      env: input.env,
      teamConfigEnabled: Boolean(input.config?.isEnabled),
      hasFeatureAccess: input.hasFeatureAccess,
    })

    if (!killSwitch.enabled) {
      if (killSwitch.reason === "global_disabled") {
        return { allowed: false, reason: "A discadora está temporariamente desativada." }
      }
      if (killSwitch.reason === "feature_unavailable") {
        return {
          allowed: false,
          reason: "A discadora não está habilitada para este time.",
        }
      }
      return {
        allowed: false,
        reason: "A discadora deste time está desativada no momento.",
      }
    }

    return { allowed: true }
  }

  assertCampaignAllowed(
    config: DialerTeamConfigRecord,
    campaignId: number,
  ): DialerTenantScopeCheckResult {
    if (!config.externalCampaignIds.includes(campaignId)) {
      return {
        allowed: false,
        reason: "Campanha não autorizada para este time.",
      }
    }
    return { allowed: true }
  }

  assertSeatBelongsToOperator(
    seat: DialerLicenseSeatRecord | null,
    teamId: string,
    profileId: string,
  ): DialerTenantScopeCheckResult {
    if (!seat || seat.status !== "ASSIGNED") {
      return {
        allowed: false,
        reason: "Nenhum ramal ativo está vinculado ao seu perfil.",
      }
    }
    if (seat.assignedTeamId !== teamId || seat.assignedProfileId !== profileId) {
      return {
        allowed: false,
        reason: "Este ramal não pertence ao operador ou ao time informado.",
      }
    }
    return { allowed: true }
  }
}

export const dialerTenantScopeGuard = new DialerTenantScopeGuard()
