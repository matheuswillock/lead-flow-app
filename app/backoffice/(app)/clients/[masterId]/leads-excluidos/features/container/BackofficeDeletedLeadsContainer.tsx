"use client"

import { BackofficeDeletedLeadsContainer } from "@/app/backoffice/features/deleted-leads/container/BackofficeDeletedLeadsContainer"
import { CLIENT_DELETED_LEADS_UI } from "../context/BackofficeDeletedLeadsTypes"

/** Página do cliente: passa ao container compartilhado os rótulos, o texto do lote e o link de volta. */
export function ClientDeletedLeadsContainer({ masterId }: { masterId: string }) {
  return <BackofficeDeletedLeadsContainer {...CLIENT_DELETED_LEADS_UI} backHref={`/backoffice/clients/${masterId}`} />
}
