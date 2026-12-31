"use client"

import { BackofficeDeletedLeadsContainer } from "@/app/backoffice/features/deleted-leads/container/BackofficeDeletedLeadsContainer"
import { CRM_DELETED_LEADS_UI } from "../context/BackofficeDeletedLeadsTypes"

/** CRM: passa ao container compartilhado os rótulos, o texto do lote e o link de volta. */
export function CrmDeletedLeadsContainer() {
  return <BackofficeDeletedLeadsContainer {...CRM_DELETED_LEADS_UI} />
}
