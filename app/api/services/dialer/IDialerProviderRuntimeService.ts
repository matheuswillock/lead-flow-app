import type {
  DialerProviderAccountCredentials,
  DialerTeamRuntimeCredentials,
  IDialerProvider,
} from "@/lib/dialer-provider/contracts"
import type {
  DialerProviderAccountRecord,
  DialerTeamConfigRecord,
} from "@/app/api/infra/data/repositories/dialer/IDialerRepository"

export interface IDialerProviderRuntimeService {
  getProvider(providerKey: string): IDialerProvider
  buildAccountCredentials(
    account: DialerProviderAccountRecord,
  ): DialerProviderAccountCredentials
  buildTeamRuntimeCredentials(
    account: DialerProviderAccountRecord,
    teamConfig: DialerTeamConfigRecord,
  ): DialerTeamRuntimeCredentials
  decryptSecret(valueCiphertext: string, keyId: string): string
  encryptSecret(plaintext: string): { readonly keyId: string; readonly valueCiphertext: string }
}
