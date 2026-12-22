import { leadStatusLabels } from "@/lib/lead-status"
import { deletedLeadStatusCatalog } from "@/app/backoffice/features/deleted-leads/context/deletedLeadStatusCatalog"

/** Página do cliente: leads de estúdio. Status, texto do lote e coluna de time são desta página. */
export const CLIENT_DELETED_LEADS_UI = {
  ...deletedLeadStatusCatalog(leadStatusLabels),
  batchDescription:
    "Os leads voltam ao funil dos times e saem da lixeira. Se algum não voltar, ele fica selecionado e o motivo aparece aqui.",
  showTeamColumn: true,
  backLabel: "Voltar ao cliente",
} as const
