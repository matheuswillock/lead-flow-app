export type BackofficeProposalStatusKey = "active" | "accepted" | "expired" | "revoked"

export type ProposalDeliverableDraft = {
  title: string
  volume: string
  description: string
  estimate: string
  totalCents: number
}

export type BackofficeProposalItem = {
  id: string
  publicCode: string
  shareUrl: string
  leadId: string
  leadName: string
  leadPhone: string | null
  leadEmail: string | null
  productId: string
  productName: string
  productType: string
  title: string
  recipients: string[]
  deliverables: ProposalDeliverableDraft[]
  inclusions: string[]
  termMonths: number
  totalCents: number
  maxInstallments: number
  whatsappPhone: string
  whatsappMessage: string
  status: BackofficeProposalStatusKey
  expiresAt: string
  sentAt: string | null
  viewedAt: string | null
  revokedAt: string | null
  createdAt: string
  updatedAt: string
}

export type BackofficeProposalLeadOption = {
  id: string
  name: string
  email: string | null
  phone: string | null
}

export type BackofficeProposalProductOption = {
  id: string
  name: string
  description: string | null
  type: "PLAN" | "ADDON"
  isActive: boolean
}

export type CreateBackofficeProposalPayload = {
  leadId: string
  productId?: string | null
  newProduct?: {
    name: string
    description?: string | null
    type?: "PLAN" | "ADDON"
  } | null
  title?: string
  recipients: string[]
  deliverables: ProposalDeliverableDraft[]
  inclusions?: string[]
  termMonths: number
  totalCents: number
  maxInstallments: number
  validityDays?: number
  expiresAt?: string | null
  whatsappPhone?: string
  whatsappMessage?: string
}
