import { resolveDialerProvider } from "@/app/api/infra/providers/dialer/registry"
import { dialerRateLimitRepository } from "@/app/api/infra/data/repositories/dialer/DialerRateLimitRepository"
import type {
  DialerProviderAccountRecord,
  DialerTeamConfigRecord,
} from "@/app/api/infra/data/repositories/dialer/IDialerRepository"
import type {
  DialerProviderAccountCredentials,
  DialerTeamRuntimeCredentials,
  IDialerProvider,
} from "@/lib/dialer-provider/contracts"
import {
  decryptDialerSecret,
  encryptDialerSecret,
} from "@/lib/dialer-provider/credential-cipher"
import { DialerRateLimitGate } from "@/lib/dialer-provider/rate-limit-gate"
import type { IDialerProviderRuntimeService } from "./IDialerProviderRuntimeService"

export class DialerProviderRuntimeService implements IDialerProviderRuntimeService {
  private readonly rateLimitGate: DialerRateLimitGate

  constructor(rateLimitGate?: DialerRateLimitGate) {
    this.rateLimitGate = rateLimitGate ?? new DialerRateLimitGate(dialerRateLimitRepository)
  }

  getProvider(providerKey: string): IDialerProvider {
    return resolveDialerProvider(providerKey, { rateLimitGate: this.rateLimitGate })
  }

  buildAccountCredentials(
    account: DialerProviderAccountRecord,
  ): DialerProviderAccountCredentials {
    return {
      providerKey: account.providerKey,
      subdomain: account.subdomain,
      sipDomain: account.sipDomain,
      sipWssUrl: account.sipWssUrl,
      masterToken: decryptDialerSecret(account.encryptedMasterToken, account.encryptionKeyId),
    }
  }

  buildTeamRuntimeCredentials(
    account: DialerProviderAccountRecord,
    teamConfig: DialerTeamConfigRecord,
  ): DialerTeamRuntimeCredentials {
    return {
      providerKey: account.providerKey,
      subdomain: account.subdomain,
      externalTeamId: teamConfig.externalTeamId,
      supervisorToken: decryptDialerSecret(
        teamConfig.encryptedSupervisorToken,
        teamConfig.encryptionKeyId,
      ),
      agentServiceToken: decryptDialerSecret(
        teamConfig.encryptedAgentServiceToken,
        teamConfig.encryptionKeyId,
      ),
    }
  }

  decryptSecret(valueCiphertext: string, keyId: string): string {
    return decryptDialerSecret(valueCiphertext, keyId)
  }

  encryptSecret(plaintext: string): {
    readonly keyId: string
    readonly valueCiphertext: string
  } {
    return encryptDialerSecret(plaintext)
  }
}

export const dialerProviderRuntimeService = new DialerProviderRuntimeService()
