import { BACKOFFICE_EMAIL_DOMAIN, normalizeBackofficeEmail } from "@/lib/backoffice/email-domain"

/**
 * Contas de suporte e time interno que podem participar de times de clientes para atendimento,
 * mas não devem ser cobradas nem listadas como usuários adicionais no checkout de renovação.
 */
export const SUPPORT_BILLING_EMAILS: ReadonlySet<string> = new Set([
  "matheuswillock@gmail.com",
  "bruno@onsidemarketing.com.br",
  "dtaytson@gmail.com",
  "bgeovanaa234@gmail.com",
  "thuane@onsidemarketing.com.br",
  "marketing@onsidemarketing.com.br",
  "dudagora@gmail.com",
])

export type SupportBillingUserCandidate = {
  email?: string | null
  hasBackofficeUser?: boolean
}

/** Indica se o e-mail pertence ao time interno/suporte da plataforma. */
export function isSupportBillingEmail(email: string | null | undefined): boolean {
  if (!email) return false
  const normalized = normalizeBackofficeEmail(email)
  if (!normalized) return false
  return normalized.endsWith(BACKOFFICE_EMAIL_DOMAIN) || SUPPORT_BILLING_EMAILS.has(normalized)
}

/**
 * Identifica usuários de suporte pelo vínculo de usuário backoffice ou pelo e-mail interno/de suporte.
 * Não usa `teamMember.role === "backoffice"` porque clientes podem ter membros próprios com esse papel.
 */
export function isSupportBillingUser(user: SupportBillingUserCandidate): boolean {
  return Boolean(user.hasBackofficeUser) || isSupportBillingEmail(user.email)
}

/** Filtra apenas usuários cobráveis, removendo contas de suporte/backoffice interno. */
export function filterBillableUsers<T extends SupportBillingUserCandidate>(users: readonly T[]): T[] {
  return users.filter((user) => !isSupportBillingUser(user))
}
