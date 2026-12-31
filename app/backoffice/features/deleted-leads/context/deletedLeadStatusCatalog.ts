/** Rótulo e opções do filtro de status a partir do catálogo de quem está na tela. Nunca mostra a chave técnica. */
export const UNKNOWN_DELETED_LEAD_STATUS_LABEL = "Sem status"

export type DeletedLeadStatusCatalog = {
  statusLabel: (status: string) => string
  statusOptions: ReadonlyArray<{ value: string; label: string }>
}

export function deletedLeadStatusCatalog(labels: Readonly<Record<string, string>>): DeletedLeadStatusCatalog {
  return {
    statusLabel: (status) => labels[status] ?? UNKNOWN_DELETED_LEAD_STATUS_LABEL,
    statusOptions: Object.entries(labels).map(([value, label]) => ({ value, label })),
  }
}
