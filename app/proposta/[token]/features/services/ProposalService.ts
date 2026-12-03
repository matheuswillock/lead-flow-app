import { buildWhatsAppLink } from "@/lib/lead-interview/interview-whatsapp"
import type { CommercialProposal, InvestmentSummary, ProposalView } from "../context/ProposalTypes"
import type { IProposalService } from "./IProposalService"
import { PROPOSALS } from "./proposalRegistry"

export function summarizeInvestment(proposal: CommercialProposal): InvestmentSummary {
  const { termMonths, maxInstallments } = proposal
  const lines = proposal.deliverables.map((deliverable) => ({
    label: deliverable.title,
    totalCents: deliverable.totalCents,
    monthlyCents: Math.round(deliverable.totalCents / termMonths),
  }))
  const totalCents = lines.reduce((sum, line) => sum + line.totalCents, 0)

  return {
    termMonths,
    lines,
    totalCents,
    monthlyCents: Math.round(totalCents / termMonths),
    installments: maxInstallments,
    installmentCents: Math.round(totalCents / maxInstallments),
  }
}

export function joinRecipients(recipients: string[]): string {
  if (recipients.length <= 1) return recipients.join("")
  return `${recipients.slice(0, -1).join(", ")} e ${recipients.at(-1)}`
}

export function toProposalView(proposal: CommercialProposal): ProposalView {
  const whatsappUrl = buildWhatsAppLink(proposal.whatsapp.phone, proposal.whatsapp.message)
  if (!whatsappUrl) throw new Error(`Telefone de WhatsApp inválido na proposta ${proposal.token}`)

  return {
    recipientsLabel: joinRecipients(proposal.recipients),
    deliverables: proposal.deliverables,
    inclusions: proposal.inclusions,
    investment: summarizeInvestment(proposal),
    whatsappUrl,
  }
}

export function createProposalService(proposals: readonly CommercialProposal[]): IProposalService {
  return {
    findByToken(token) {
      const proposal = proposals.find((candidate) => candidate.token === token)
      return proposal ? toProposalView(proposal) : null
    },
  }
}

export const proposalService = createProposalService(PROPOSALS)
