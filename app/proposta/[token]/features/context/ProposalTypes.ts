export interface ProposalDeliverable {
  title: string
  volume: string
  description: string
  estimate: string
  totalCents: number
}

/** Proposta comercial privada, acessível só pelo token do link. Valores em centavos, pelo período inteiro. */
export interface CommercialProposal {
  token: string
  recipients: string[]
  termMonths: number
  maxInstallments: number
  deliverables: ProposalDeliverable[]
  /** Itens entregues sem custo adicional, exibidos na composição do investimento. */
  inclusions: string[]
  whatsapp: { phone: string; message: string }
}

export interface InvestmentLine {
  label: string
  totalCents: number
  monthlyCents: number
}

export interface InvestmentSummary {
  termMonths: number
  lines: InvestmentLine[]
  totalCents: number
  monthlyCents: number
  installments: number
  installmentCents: number
}

export interface ProposalView {
  recipientsLabel: string
  deliverables: ProposalDeliverable[]
  inclusions: string[]
  investment: InvestmentSummary
  whatsappUrl: string
  expiresAt?: string | null
  productName?: string | null
}
