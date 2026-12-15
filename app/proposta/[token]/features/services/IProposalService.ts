import type { ProposalView } from "../context/ProposalTypes"

export interface IProposalService {
  /** Resolve a proposta pelo token do link. `null` quando o token não corresponde a nenhuma proposta. */
  findByToken(token: string): ProposalView | null
}
