/** Variável que liga o repasse da carteira antiga no vencimento. Ausente, vazia ou diferente de "true" = desligado. */
export const PROVIDER_RENEWAL_ENABLED_ENV = "PAYMENT_PROVIDER_RENEWAL_ENABLED"

/**
 * Ponto único de leitura do kill switch do repasse por cron, que passa a conta ao provedor ativo no
 * vencimento, sem pagamento. O corte feito quando a renovação é paga não depende desta chave: todo
 * pagamento migra a conta (decisão 11).
 */
export function isProviderRenewalEnabled(
  env: Readonly<Partial<Record<string, string | undefined>>> = process.env,
): boolean {
  return env[PROVIDER_RENEWAL_ENABLED_ENV]?.trim().toLowerCase() === "true"
}
