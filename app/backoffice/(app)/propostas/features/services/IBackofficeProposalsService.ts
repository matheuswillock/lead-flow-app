import type {
  BackofficeProposalItem,
  BackofficeProposalLeadOption,
  BackofficeProposalProductOption,
  BackofficeProposalStatusKey,
  CreateBackofficeProposalPayload,
} from "../context/BackofficeProposalsTypes"

export interface IBackofficeProposalsService {
  listProposals(filters?: {
    leadId?: string
    status?: BackofficeProposalStatusKey
    search?: string
  }): Promise<BackofficeProposalItem[]>
  listLeads(): Promise<BackofficeProposalLeadOption[]>
  listProducts(): Promise<BackofficeProposalProductOption[]>
  createProposal(payload: CreateBackofficeProposalPayload): Promise<BackofficeProposalItem>
  markSent(proposalId: string): Promise<BackofficeProposalItem>
  revokeProposal(proposalId: string): Promise<BackofficeProposalItem>
}
