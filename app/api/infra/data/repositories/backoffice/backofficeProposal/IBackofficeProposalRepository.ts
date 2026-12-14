import type { BackofficeProposalStatus, Prisma } from "@prisma/client"

export type BackofficeProposalDeliverableSnapshot = {
  title: string
  volume: string
  description: string
  estimate: string
  totalCents: number
}

export type BackofficeProposalRecord = {
  id: string
  publicCode: string
  leadId: string | null
  productId: string
  title: string
  recipients: string[]
  deliverablesJson: Prisma.JsonValue
  inclusions: string[]
  termMonths: number
  totalCents: number
  maxInstallments: number
  whatsappPhone: string
  whatsappMessage: string
  status: BackofficeProposalStatus
  expiresAt: Date
  sentAt: Date | null
  viewedAt: Date | null
  revokedAt: Date | null
  createdByProfileId: string | null
  createdAt: Date
  updatedAt: Date
  lead: {
    id: string
    name: string
    email: string | null
    phone: string | null
  } | null
  product: {
    id: string
    name: string
    description: string | null
    type: string
  }
}

export type CreateBackofficeProposalInput = {
  publicCode: string
  leadId: string | null
  productId: string
  title: string
  recipients: string[]
  deliverablesJson: BackofficeProposalDeliverableSnapshot[]
  inclusions: string[]
  termMonths: number
  totalCents: number
  maxInstallments: number
  whatsappPhone: string
  whatsappMessage: string
  expiresAt: Date
  createdByProfileId: string
}

export type ListBackofficeProposalsFilters = {
  leadId?: string
  status?: BackofficeProposalStatus
  search?: string
}

export interface IBackofficeProposalRepository {
  create(data: CreateBackofficeProposalInput): Promise<BackofficeProposalRecord>
  findById(id: string): Promise<BackofficeProposalRecord | null>
  findByPublicCode(publicCode: string): Promise<BackofficeProposalRecord | null>
  findByLeadId(leadId: string): Promise<BackofficeProposalRecord[]>
  findAll(filters?: ListBackofficeProposalsFilters): Promise<BackofficeProposalRecord[]>
  markSent(id: string, sentAt: Date): Promise<BackofficeProposalRecord>
  markViewed(id: string, viewedAt: Date): Promise<void>
  revoke(id: string, revokedAt: Date): Promise<BackofficeProposalRecord>
}
