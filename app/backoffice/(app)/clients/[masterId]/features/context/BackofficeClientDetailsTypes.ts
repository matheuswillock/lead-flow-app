export interface BackofficeClientTeamMember {
  id: string
  teamMemberId: string
  fullName: string | null
  email: string
  phone: string | null
  addedAt: string
  role: string
  googleCalendarConnected: boolean
  googleEmail: string | null
  functions: string[]
  /** Flag global do perfil — true também para o master de outra conta. */
  isMaster: boolean
  /** Dono desta conta. É este que trava o papel e a remoção do time. */
  isAccountMaster: boolean
  canCreateAccountUsers: boolean
  canManageAccountTeams: boolean
  canTransferAccountLeads: boolean
  canViewAllTeams: boolean
  accessStatus: "pending_first_access" | "active"
  hasCompletedFirstAccess: boolean
  lastSignInAt: string | null
}

export interface BackofficeClientTeam {
  id: string
  name: string
  createdAt: string
  membersCount: number
  members: BackofficeClientTeamMember[]
  transferRoutes: Array<{ teamId: string; teamName: string }>
}

export interface BackofficeClientDetails {
  id: string
  fullName: string | null
  email: string
  phone: string | null
  cpfCnpj: string | null
  postalCode: string | null
  address: string | null
  addressNumber: string | null
  neighborhood: string | null
  complement: string | null
  city: string | null
  state: string | null
  functions: string[]
  profileIconUrl: string | null
  createdAt: string
  linkedUsersCount: number
  plan: {
    label: string
    amount: number | null
    kind: "lifetime" | "monthly" | "trial" | "none"
  }
  subscription: {
    hasAccess: boolean
    accessMode: "full" | "read_only" | "none"
    status: string | null
  }
  teams: BackofficeClientTeam[]
  allTeams: Array<{ id: string; name: string; membersCount: number }>
  teamsPagination: BackofficePagination
  userType: {
    slug: "common" | "member_pro"
    isExpired: boolean
    accessExpiresAt: string | null
  }
  hasUnlimitedUsers: boolean
  hasMonthlyPixOffer: boolean
  multiskillEnabled: boolean
  isBanned?: boolean
  accessStatus: "pending_first_access" | "active"
  hasCompletedFirstAccess: boolean
  lastSignInAt: string | null
}

/** Dados da baixa externa: o comprovante chega como arquivo ou, onde não há upload, como URL. */
export type ExternalPaymentInput = {
  reference: string
  proofUrl?: string | null
  proofFile?: File | null
}

export interface BackofficeClientInvoice {
  id: string
  invoiceIdDisplay: string
  invoiceName: string
  invoiceKind: "subscription" | "addon_user" | "addon_team" | "other"
  source: "provider" | "adhesion" | "renewal" | "purchase" | "pending_action" | "external_payment"
  /** Chave do provedor que cobrou; `null` enquanto nenhuma cobrança foi emitida. */
  provider: string | null
  status:
    | "PAID"
    | "PAID_EXTERNALLY"
    | "UPCOMING"
    | "OVERDUE"
    | "EXPIRED"
    | "REFUSED"
    | "CANCELED"
    | "REFUNDED"
    | "IN_REVIEW"
    | "WAIVED"
    | "UNKNOWN"
  statusGroup: "paid" | "overdue" | "upcoming" | "closed"
  value: number
  dateCreated: string | null
  dueDate: string | null
  paymentDate: string | null
  description: string
  billingType: "PIX" | "BOLETO" | "CREDIT_CARD" | "EXTERNAL" | "UNDEFINED"
  invoiceUrl: string | null
  bankSlipUrl: string | null
  invoiceNumber: string | null
  checkoutUrl: string | null
  pendingActionId: string | null
  /** O servidor decide o que é possível em cada fatura; a tela só obedece. */
  actions: {
    canEdit: boolean
    canCancel: boolean
    canMarkPaidExternally: boolean
    canNotify: boolean
  }
}

export interface BackofficeClientInvoicesResult {
  items: BackofficeClientInvoice[]
  pagination: BackofficePagination
  summary: {
    charged: number
    upcoming: number
    overdue: number
    closed: number
  }
  filters: BackofficeClientInvoiceFilters
  /** Origens que não responderam; vazio quando a lista está completa. */
  incompleteSources: string[]
}

export interface BackofficeClientInvoiceFilters {
  status: "all" | "paid" | "overdue" | "upcoming" | "closed"
  period: "all" | "7d" | "30d" | "90d" | "this_month"
}

export interface BackofficeClientPendingAction {
  id: string
  actionType: string
  actionTypeLabel: string
  status: "pending" | "applied" | "failed" | "canceled" | string
  paymentId: string | null
  teamId: string | null
  value: number
  createdAt: string
  updatedAt: string
  description: string
  target: {
    name: string | null
    email: string | null
    role: string | null
    teamId: string | null
  }
  checkoutUrl: string | null
  invoiceId: string
  canCancel: boolean
}

export interface BackofficeClientPendingActionsResult {
  items: BackofficeClientPendingAction[]
  totalItems: number
}

/** Aceite dos documentos legais: renovação (source "renewal") ou ação de add-on (source "pending_action"). */
export interface BackofficeClientAcceptance {
  id: string
  source: "renewal" | "pending_action"
  actionType: string | null
  acceptedAt: string
  version: string
  documents: string[]
}

export interface BackofficeClientDetailsFilters {
  query: string
}

export interface BackofficePagination {
  page: number
  pageSize: number
  totalItems: number
  totalPages: number
  hasNextPage: boolean
  hasPreviousPage: boolean
}

export interface BackofficeMasterTransferPerson {
  id: string
  name: string
  email: string
}

/** Prévia da troca de master: o que passa para o novo master e o que impede a troca. */
export interface BackofficeMasterTransferPreview {
  from: BackofficeMasterTransferPerson
  to: BackofficeMasterTransferPerson
  teamCount: number
  leadCount: number
  operatorCount: number
  subscriptionStatus: string | null
  userTypeSlug: string | null
  featureGrantCount: number
  blockedReason: string | null
}
