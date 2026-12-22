import { BACKOFFICE_CRM_STATUS_LABELS } from "@/app/backoffice/(app)/crm/features/context/BackofficeCrmTypes"
import { deletedLeadStatusCatalog } from "@/app/backoffice/features/deleted-leads/context/deletedLeadStatusCatalog"

/** CRM do backoffice: leads de `backoffice_leads`, sem time. Status, texto do lote e link são desta página. */
export const CRM_DELETED_LEADS_UI = {
  ...deletedLeadStatusCatalog(BACKOFFICE_CRM_STATUS_LABELS),
  batchDescription:
    "Os leads voltam ao funil do backoffice e saem da lixeira. Se algum não voltar, ele fica selecionado e o motivo aparece aqui.",
  showTeamColumn: false,
  backHref: "/backoffice/crm",
  backLabel: "Voltar ao CRM",
} as const
