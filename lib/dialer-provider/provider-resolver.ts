import type { IDialerProvider } from "./contracts"
import type { DialerProviderKey } from "./types"

export type DialerProviderFactory<TDeps = unknown> = (deps?: TDeps) => IDialerProvider

/**
 * Único registro que mapeia a chave persistida do provedor para a implementação concreta.
 * Nenhum módulo de domínio, UseCase ou UI deve conhecer diretamente o provedor vigente.
 */
export function createDialerProviderResolver<TDeps = unknown>(
  factories: Record<DialerProviderKey, DialerProviderFactory<TDeps>>,
) {
  return (providerKey: DialerProviderKey, deps?: TDeps): IDialerProvider => {
    const normalizedKey = providerKey.trim().toLowerCase()
    const factory = factories[normalizedKey]
    if (!factory) {
      throw new Error(`Provedor de discadora não suportado: ${providerKey}`)
    }
    return factory(deps)
  }
}
