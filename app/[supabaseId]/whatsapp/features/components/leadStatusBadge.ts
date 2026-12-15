export interface LeadStatusBadgeMeta {
  label: string
  className: string
}

const LEAD_STATUS_BADGE_MAP: Record<string, LeadStatusBadgeMeta> = {
  new_opportunity: {
    label: "Nova oportunidade",
    className: "border-sky-500/30 bg-sky-500/10 text-sky-600 dark:text-sky-400",
  },
  scheduled: {
    label: "Agendado",
    className: "border-violet-500/30 bg-violet-500/10 text-violet-600 dark:text-violet-400",
  },
  no_show: {
    label: "No-show",
    className: "border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400",
  },
  pricingRequest: {
    label: "Cotação solicitada",
    className: "border-indigo-500/30 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400",
  },
  future_sale: {
    label: "Venda futura",
    className: "border-cyan-500/30 bg-cyan-500/10 text-cyan-600 dark:text-cyan-400",
  },
  offerNegotiation: {
    label: "Em negociação",
    className: "border-orange-500/30 bg-orange-500/10 text-orange-600 dark:text-orange-400",
  },
  pending_documents: {
    label: "Docs pendentes",
    className: "border-yellow-500/30 bg-yellow-500/10 text-yellow-600 dark:text-yellow-400",
  },
  offerSubmission: {
    label: "Proposta enviada",
    className: "border-blue-500/30 bg-blue-500/10 text-blue-600 dark:text-blue-400",
  },
  dps_agreement: {
    label: "DPS / Aceite",
    className: "border-teal-500/30 bg-teal-500/10 text-teal-600 dark:text-teal-400",
  },
  invoicePayment: {
    label: "Pagamento",
    className: "border-lime-500/30 bg-lime-500/10 text-lime-700 dark:text-lime-400",
  },
  contract_finalized: {
    label: "Contrato finalizado",
    className: "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
  },
  disqualified: {
    label: "Desqualificado",
    className: "border-zinc-500/30 bg-zinc-500/10 text-zinc-600 dark:text-zinc-400",
  },
  opportunityLost: {
    label: "Perdido",
    className: "border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400",
  },
  operator_denied: {
    label: "Recusado",
    className: "border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-400",
  },
}

export const LEAD_STATUS_VALUES = Object.keys(LEAD_STATUS_BADGE_MAP)

export function getLeadStatusBadgeMeta(status: string | null | undefined): LeadStatusBadgeMeta {
  if (!status) {
    return {
      label: "Sem status",
      className: "border-border bg-muted/60 text-muted-foreground",
    }
  }
  return (
    LEAD_STATUS_BADGE_MAP[status] ?? {
      label: status,
      className: "border-border bg-muted/60 text-muted-foreground",
    }
  )
}
