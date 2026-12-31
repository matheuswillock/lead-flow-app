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

/** Registro local que recebe a baixa externa de uma fatura (espelha o backend). */
export type ExternalPaymentOrigin =
  | "pending_action"
  | "platform_purchase"
  | "change_order"
  | "adhesion_installment"
  | "asaas_unlinked"

export interface BackofficeClientInvoice {
  id: string
  invoiceIdDisplay: string
  invoiceName: string
  invoiceKind: "subscription" | "addon_user" | "addon_team" | "other"
  source: "asaas" | "pending_action" | "adhesion_external" | "external_payment"
  status: string
  statusGroup: "paid" | "overdue" | "upcoming" | "other"
  value: number
  dateCreated: string | null
  dueDate: string | null
  paymentDate: string | null
  description: string
  billingType: string
  invoiceUrl: string | null
  bankSlipUrl: string | null
  invoiceNumber: string | null
  checkoutUrl: string | null
  pendingActionId: string | null
  /** Registro local que recebe a baixa externa; ausente/`null` quando a fatura não tem onde gravá-la. */
  externalPaymentOrigin?: ExternalPaymentOrigin | null
}

export interface BackofficeClientInvoicesResult {
  items: BackofficeClientInvoice[]
  pagination: BackofficePagination
  summary: {
    charged: number
    upcoming: number
    overdue: number
  }
  filters: BackofficeClientInvoiceFilters
}

export interface BackofficeClientInvoiceFilters {
  status: "all" | "paid" | "overdue" | "upcoming"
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
