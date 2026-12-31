import { Output } from "@/lib/output"
import { isDialerGloballyEnabled } from "@/lib/dialer-provider/feature-kill-switch"
import {
  getDialerAgentChannelTopic,
  getDialerTeamLiveChannelTopic,
} from "@/lib/dialer-provider/realtime-topic"
import { dialerRepository } from "@/app/api/infra/data/repositories/dialer/DialerRepository"
import type { IDialerRepository } from "@/app/api/infra/data/repositories/dialer/IDialerRepository"
import { dialerProviderRuntimeService } from "@/app/api/services/dialer/DialerProviderRuntimeService"
import type { IDialerProviderRuntimeService } from "@/app/api/services/dialer/IDialerProviderRuntimeService"
import type { IDialerBridgeTargetsUseCase } from "./IDialerBridgeTargetsUseCase"

export class DialerBridgeTargetsUseCase implements IDialerBridgeTargetsUseCase {
  constructor(
    private readonly repository: IDialerRepository = dialerRepository,
    private readonly runtime: IDialerProviderRuntimeService = dialerProviderRuntimeService,
    private readonly env: Readonly<Record<string, string | undefined>> = process.env,
  ) {}

  async listActiveTargets(): Promise<Output> {
    try {
      if (!isDialerGloballyEnabled(this.env)) {
        return new Output(true, [], [], { enabled: false, targets: [] })
      }

      const rows = await this.repository.listBridgeTargets()
      const targets = rows.flatMap((row) => {
        const agentServiceToken = this.runtime.decryptSecret(
          row.encryptedAgentServiceToken,
          row.encryptionKeyId,
        )
        const teamLiveTopic = getDialerTeamLiveChannelTopic(row.teamId)

        return row.assignedSeats.map((seat) => ({
          connectionKey: `${row.teamId}:${seat.externalAgentId}`,
          teamId: row.teamId,
          providerKey: row.providerKey,
          subdomain: row.subdomain,
          externalTeamId: row.externalTeamId,
          externalCampaignIds: row.externalCampaignIds,
          externalAgentId: seat.externalAgentId,
          profileId: seat.profileId,
          agentServiceToken,
          agentTopic: getDialerAgentChannelTopic(row.teamId, seat.externalAgentId),
          teamLiveTopic,
        }))
      })

      return new Output(true, [], [], { enabled: true, targets })
    } catch (error) {
      console.error("[DialerBridgeTargetsUseCase.listActiveTargets]", error)
      return new Output(false, [], ["Erro ao carregar alvos de tempo real da discadora."], null)
    }
  }
}

export const dialerBridgeTargetsUseCase = new DialerBridgeTargetsUseCase()
