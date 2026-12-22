import type { Prisma } from "@prisma/client";

/** Lead como a carteira lista: mesmos campos que o antigo include, em select. */
export const portfolioLeadSelect = {
  id: true,
  leadCode: true,
  name: true,
  ticket: true,
  currentValue: true,
  soldPlan: true,
  contractDueDate: true,
  closerId: true,
  assignee: { select: { id: true, fullName: true } },
  closer: { select: { id: true, fullName: true, deletedAt: true, teamMemberships: { select: { teamId: true } } } },
  LeadFinalized: {
    select: { operadora: true, startDateAt: true, contractType: true, holder: { select: { razaoSocial: true } } },
    orderBy: { createdAt: "desc" as const },
    take: 1,
  },
} satisfies Prisma.LeadSelect;

/** Entrada da carteira com o lead, em select (mesmos campos do antigo include da carteira). */
export const portfolioEntrySelect = {
  id: true,
  teamId: true,
  portfolioStatus: true,
  renewalStatus: true,
  renewalAmount: true,
  source: true,
  note: true,
  lastContactAt: true,
  createdAt: true,
  updatedAt: true,
  lead: { select: portfolioLeadSelect },
} satisfies Prisma.LeadPortfolioSelect;

export type PortfolioEntryRecord = Prisma.LeadPortfolioGetPayload<{ select: typeof portfolioEntrySelect }>;
