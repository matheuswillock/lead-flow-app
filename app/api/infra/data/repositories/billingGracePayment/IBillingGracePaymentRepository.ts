import type { BillingGracePayment, Prisma } from "@prisma/client"
import type { RenewalAccount, RenewalAddedUserInput } from "@/app/api/shared/billing/renewalQuote"
import type { ExternalPaymentRecord } from "@/lib/billing/external-payment"
import type { LeadAuditContext } from "@/lib/leads/lead-audit-context"

/** Lead que perdeu o responsável porque o usuário foi revogado na renovação. */
export type RevokedLeadRelease = {
  id: string
  leadCode: string | null
  name: string
  status: string | null
  teamId: string | null
}

/** Pagamento concluído agora, com os leads soltos nesta conclusão (vazio se já estava concluído). */
export type CompletedBillingGracePayment = BillingGracePayment & { releasedLeads: RevokedLeadRelease[] }

export type CreateBillingGracePaymentInput = {
  accountId: string
  teamId: string | null
  subscriptionId: string | null
  cycle: string
  amountCents: number
  effectivePriceCents: number
  provider: string
  providerEnvironment: string
  idempotencyKey: string
  quoteExpiresAt: Date
  /** Usuários que o master não manteve; saem dos times ao confirmar o pagamento. */
  revokedProfileIds: string[]
  /** Times que o master desativou na renovação; recebem soft-delete ao confirmar o pagamento. */
  revokedTeamIds: string[]
  /** Novos times adicionados na renovação; são criados ao confirmar o pagamento. */
  addedTeamNames: string[]
  /** Novos usuários adicionais incluídos na renovação (planos não anuais). */
  addedUsers: RenewalAddedUserInput[]
  /** Aceite dos documentos legais (ISO), carimbado pela rota de renovação. */
  termsAcceptedAt?: string
  termsVersion?: string
}

export interface IBillingGracePaymentRepository {
  findAccountContext(supabaseId: string): Promise<{
    accountId: string
    teamId: string | null
    subscriptionId: string | null
    name: string
    email: string
    taxId: string
    cellphone: string
    hasUnlimitedUsers: boolean
    hasPermanentSubscription: boolean
  } & RenewalAccount | null>
  /** Dados de contato do dono da conta, para avisar a central de vendas. */
  findAccountBuyer(accountId: string): Promise<{ fullName: string | null; email: string; phone: string | null } | null>
  create(input: CreateBillingGracePaymentInput): Promise<BillingGracePayment>
  findByIdForAccount(id: string, accountId: string): Promise<BillingGracePayment | null>
  findById(id: string): Promise<BillingGracePayment | null>
  /** Renovações da conta que carregam aceite dos documentos legais (para a aba Aceite do backoffice). */
  listTermsAcceptancesByAccountId(accountId: string): Promise<Array<Pick<BillingGracePayment, "id" | "termsAcceptedAt" | "termsVersion">>>
  /** A chave de idempotência é do cliente: só vale dentro da conta que a enviou. */
  findByIdempotencyKey(input: { accountId: string; idempotencyKey: string }): Promise<BillingGracePayment | null>
  attachProviderAttempt(input: {
    id: string
    providerSessionId: string
    providerAttemptId: string
    providerExternalId?: string | null
    paymentInstructions?: Prisma.InputJsonValue
  }): Promise<BillingGracePayment>
  markConfirmed(input: {
    id: string
    providerExternalId: string
    confirmedAt: Date
  }): Promise<BillingGracePayment | null>
  /**
   * Grava a baixa externa e reabre a renovação para ser liquidada. `null` quando ela já foi concluída:
   * é a escrita condicional que impede duas baixas simultâneas de renovar duas vezes.
   */
  recordExternalPayment(id: string, externalPayment: ExternalPaymentRecord): Promise<BillingGracePayment | null>
  markFailed(id: string, reason: string): Promise<BillingGracePayment | null>
  /** `audit` é quem confirmou a renovação (usuário autenticado, webhook, cron ou backoffice): vai para a auditoria dos leads soltos. */
  completeAndRestoreAccess(id: string, audit: LeadAuditContext, now?: Date): Promise<CompletedBillingGracePayment | null>
  /** Contatos dos usuários revogados (o perfil permanece; só perde os times da conta). */
  findProfilesForRenewalNotice(profileIds: string[]): Promise<Array<{ id: string; email: string; fullName: string | null }>>
}
