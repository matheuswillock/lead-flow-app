import type {
  BackofficeAdhesion,
  BackofficeAdhesionBillingCycle,
  BackofficeAdhesionPlan,
  BackofficeAdhesionStatus,
  BackofficeLead,
  BackofficeUser,
  Profile,
} from "@prisma/client"
import type { AsaasAccountId } from "@/lib/asaas"
import type { LeadAuditContext } from "@/lib/leads/lead-audit-context"

export type BackofficeAdhesionUserRelation = Pick<
  BackofficeUser,
  "id" | "email" | "isActive" | "isSdr" | "isCloser"
> & {
  profile: Pick<Profile, "fullName" | "email">
}

export type BackofficeAdhesionLeadRelation = Pick<
  BackofficeLead,
  | "id"
  | "name"
  | "email"
  | "phone"
  | "cpfCnpj"
  | "status"
  | "sdrBackofficeUserId"
  | "closerBackofficeUserId"
> & {
  /** Empresa do lead (nome fantasia ou razão social); vira o nome do time padrão da conta. */
  qualificationLeadOrganization?: string | null
}

export type BackofficeAdhesionWithRelations = BackofficeAdhesion & {
  tokenPlain?: string | null
  lead: BackofficeAdhesionLeadRelation
  sdrBackofficeUser: BackofficeAdhesionUserRelation | null
  closerBackofficeUser: BackofficeAdhesionUserRelation | null
  product: { name: string } | null
}

export interface CreateBackofficeAdhesionInput {
  leadId: string
  fullName: string
  phone: string
  email?: string | null
  cpfCnpj?: string | null
  billingType?: string | null
  plan: BackofficeAdhesionPlan
  productId?: string | null
  cycle: BackofficeAdhesionBillingCycle
  modules: string[]
  extraTeams: number
  extraUsers: number
  monthlyBaseAmount: number
  monthlyExtraTeamsAmount: number
  monthlyExtraUsersAmount: number
  monthlyTotalAmount: number
  totalAmount: number
  tokenHash: string
  tokenPreview: string
  tokenPlain?: string | null
  expiresAt: Date
  sdrBackofficeUserId?: string | null
  closerBackofficeUserId?: string | null
  createdByBackofficeUserId?: string | null
  requestedUserTypeSlug?: "common" | "member_pro" | "associate" | "guest" | null
  requestedMemberProAccessExpiresAt?: Date | null
  sponsorMasterId?: string | null
  multiskillEnabled?: boolean
  hasUnlimitedUsers?: boolean
  additionalUsersData?: unknown[]
  additionalTeamsData?: unknown[]
  installmentSchedule?: number[]
  installmentLedger?: unknown[]
  /** Cupom do auto-checkout: o uso já foi reservado pelo serviço antes da criação. */
  couponId?: string | null
  couponCode?: string | null
  couponDiscountType?: "percent" | "fixed" | null
  couponDiscountValue?: number | null
  couponDiscountAmount?: number | null
  /** Auto-checkout: valor único dos adicionais no período inteiro (nulo no cadastro administrativo). */
  extrasTotalAmount?: number | null
}

export interface UpdateBackofficeAdhesionInput {
  fullName?: string
  phone?: string
  email?: string | null
  cpfCnpj?: string | null
  productId?: string | null
  cycle?: BackofficeAdhesionBillingCycle
  modules?: string[]
  extraTeams?: number
  extraUsers?: number
  monthlyBaseAmount?: number
  monthlyExtraTeamsAmount?: number
  monthlyExtraUsersAmount?: number
  monthlyTotalAmount?: number
  totalAmount?: number
  sdrBackofficeUserId?: string | null
  closerBackofficeUserId?: string | null
  billingType?: string | null
  status?: BackofficeAdhesionStatus
  tokenHash?: string
  tokenPreview?: string
  tokenPlain?: string | null
  expiresAt?: Date
  hasUnlimitedUsers?: boolean
  installmentLedger?: unknown[]
  installmentSchedule?: number[]
  asaasCustomerId?: string | null
  paidAt?: Date | null
  /** Valor único dos adicionais no período (usuário mensal x meses + time); `null` zera. */
  extrasTotalAmount?: number | null
}

export interface UpdateBackofficeAdhesionCheckoutInput {
  fullName?: string
  phone?: string
  email?: string
  cpfCnpj?: string
  postalCode?: string
  address?: string
  addressNumber?: string
  neighborhood?: string
  complement?: string | null
  city?: string
  state?: string
  asaasCustomerId?: string
  asaasPaymentId?: string | null
  asaasInstallmentId?: string | null
  installmentCount?: number | null
  billingType?: string
  paymentDueDate?: Date | null
  invoiceUrl?: string | null
  bankSlipUrl?: string | null
  pixQrCode?: string | null
  pixPayload?: string | null
  quoteSnapshot?: unknown
  quoteHash?: string | null
  quoteCreatedAt?: Date | null
}

export interface MarkBackofficeAdhesionExternalPaidInput {
  fullName: string
  phone: string
  email: string
  cpfCnpj?: string | null
  paidAt: Date
  asaasCustomerId?: string | null
}

export interface CreateBackofficeAdhesionManagerProfileInput {
  /** Nome do time padrão da conta (nome fantasia ou razão social); vazio mantém "Meu Time". */
  teamName?: string | null
  supabaseId: string
  fullName: string
  phone: string
  email: string
  asaasCustomerId?: string | null
  cpfCnpj?: string | null
  subscriptionId?: string | null
  operatorCount: number
  subscriptionStartDate: Date
  postalCode?: string | null
  address?: string | null
  addressNumber?: string | null
  neighborhood?: string | null
  complement?: string | null
  city?: string | null
  state?: string | null
  hasPermanentSubscription?: boolean
  hasUnlimitedUsers?: boolean
  multiskillEnabled?: boolean
  sponsorMasterId?: string | null
}

export interface ListBackofficeAdhesionsInput {
  page: number
  pageSize: number
  status?: BackofficeAdhesionStatus
  query?: string
}

export interface ListBackofficeAdhesionsResult {
  items: BackofficeAdhesionWithRelations[]
  totalItems: number
}

export interface BackofficeAdhesionOptions {
  leads: BackofficeAdhesionLeadRelation[]
  users: BackofficeAdhesionUserRelation[]
  sponsorOptions: Array<{ id: string; fullName: string | null; email: string | null }>
}

/** Dados de contato do lead que entra pelo auto-checkout público do CRM. */
export interface SelfCheckoutLeadContact {
  name: string
  email: string
  phone: string
  /** Momento (ISO) em que o cliente declarou ter lido e concordado com os documentos legais. */
  termsAcceptedAt?: string
  /** Versão dos documentos legais aceitos. */
  termsVersion?: string
  /** CNPJ da empresa contratante (dígitos). */
  cnpj?: string
  companyLegalName?: string
  companyTradeName?: string
}

export interface BackofficeAdhesionInvoiceSource {
  id: string
  productName: string | null
  installmentLedger: unknown
  paidAt: Date | null
  createdAt: Date
  /**
   * Customer/conta desta adesão (E3 de [[50 — Backoffice de Cobrança — Backend]],
   * C19) — ao contrário de `Profile.asaasCustomerId` (sobrescrito no cutover),
   * a adesão preserva o `cus_` histórico da conta em que nasceu. É a fonte
   * real usada para descobrir a conta legada de um master, sem depender de
   * um ledger de migração que ainda não existe.
   */
  asaasCustomerId: string | null
  asaasAccount: AsaasAccountId
}

export interface IBackofficeAdhesionRepository {
  createAndMoveLeadToAdhesion(
    data: CreateBackofficeAdhesionInput,
    audit: LeadAuditContext
  ): Promise<BackofficeAdhesionWithRelations>
  list(input: ListBackofficeAdhesionsInput): Promise<ListBackofficeAdhesionsResult>
  findById(id: string): Promise<BackofficeAdhesionWithRelations | null>
  findByLeadId(leadId: string): Promise<BackofficeAdhesionWithRelations | null>
  /**
   * Filtra por conta (E4 de [[10 — Fundações Multi-conta — Backend]], C33):
   * o mesmo `asaasPaymentId` pode existir nas duas contas durante a janela
   * dual.
   */
  findByAsaasPaymentId(
    paymentId: string,
    account: AsaasAccountId
  ): Promise<BackofficeAdhesionWithRelations | null>
  /** Mesma razão de findByAsaasPaymentId — filtra pela conta da adesão. */
  findByLedgerAsaasPaymentId(
    paymentId: string,
    account: AsaasAccountId
  ): Promise<BackofficeAdhesionWithRelations | null>
  findByCreatedProfileId(profileId: string): Promise<BackofficeAdhesionInvoiceSource[]>
  mutateInstallmentLedger(
    id: string,
    apply: (ledger: unknown) => unknown
  ): Promise<BackofficeAdhesionWithRelations>
  findByTokenHash(tokenHash: string): Promise<BackofficeAdhesionWithRelations | null>
  update(
    id: string,
    data: UpdateBackofficeAdhesionInput
  ): Promise<BackofficeAdhesionWithRelations>
  /**
   * Grava só se a adesão segue pendente e sem pagamento confirmado, tudo sob trava da linha.
   * `null` quando já não dá para alterar. Cobranças em aberto são invalidadas na mesma transação.
   */
  updateIfUnsettled(
    id: string,
    data: UpdateBackofficeAdhesionInput
  ): Promise<BackofficeAdhesionWithRelations | null>
  updateCheckoutData(
    id: string,
    data: UpdateBackofficeAdhesionCheckoutInput
  ): Promise<BackofficeAdhesionWithRelations>
  markExternalPaid(
    id: string,
    data: MarkBackofficeAdhesionExternalPaidInput
  ): Promise<BackofficeAdhesionWithRelations>
  updateStatus(
    id: string,
    status: BackofficeAdhesionStatus,
    dates?: { paidAt?: Date; overdueAt?: Date; canceledAt?: Date }
  ): Promise<BackofficeAdhesionWithRelations>
  markAccountCreated(
    id: string,
    data: { createdProfileId: string; createdSupabaseId: string }
  ): Promise<BackofficeAdhesionWithRelations>
  findProfileIdByEmail(email: string): Promise<string | null>
  /** Sempre cria um lead novo (origem landing_page); nunca reaproveita o de outra pessoa pelo e-mail. */
  createSelfCheckoutLead(
    input: SelfCheckoutLeadContact,
    audit: LeadAuditContext
  ): Promise<BackofficeAdhesionLeadRelation>
  /** Acrescenta uma linha às notas do lead, sem apagar o que já existe (ex.: aceite dos termos). */
  appendLeadNote(leadId: string, note: string, audit: LeadAuditContext): Promise<void>
  createPaidManagerProfile(
    data: CreateBackofficeAdhesionManagerProfileInput
  ): Promise<{ profileId: string; supabaseId: string }>
  activateCreatedProfileSubscription(
    profileId: string,
    data: {
      subscriptionEndDate: Date
      subscriptionCycle: string
      subscriptionNextDueDate: Date
    }
  ): Promise<void>
  revokePaidAdhesionAccess(profileId: string): Promise<void>
  upsertProfileSubscription(data: {
    profileId: string
    adhesionId: string
    productId: string
    subscriptionStatus: string
    subscriptionPlan: string
    subscriptionCycle: string
    subscriptionStartDate: Date
    subscriptionEndDate: Date
    subscriptionNextDueDate: Date
  }): Promise<void>
  clearPaymentArtifacts(id: string): Promise<BackofficeAdhesionWithRelations>
  getOptions(): Promise<BackofficeAdhesionOptions>
  cancelAdhesionAndRestoreLead(
    adhesionId: string,
    previousLeadStatus: import("@prisma/client").BackofficeLeadStatus,
    audit: LeadAuditContext
  ): Promise<void>
  updateLeadEmail(leadId: string, email: string, audit: LeadAuditContext): Promise<void>
  findProfileEmailById(profileId: string): Promise<string | null>
  updateProfileEmail(profileId: string, email: string): Promise<void>
  syncLeadAndProfileEmails(
    input: {
      leadId: string
      profileId: string | null
      email: string
    },
    audit: LeadAuditContext
  ): Promise<void>
}
