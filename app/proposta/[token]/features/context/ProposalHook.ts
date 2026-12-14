import { useContext } from "react"
import { ProposalContext } from "./ProposalContext"

export function useProposal() {
  const proposal = useContext(ProposalContext)
  if (!proposal) throw new Error("useProposal precisa estar dentro de ProposalProvider")
  return proposal
}
