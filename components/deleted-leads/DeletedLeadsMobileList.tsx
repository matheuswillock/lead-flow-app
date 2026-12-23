"use client"

import { Skeleton } from "@/components/reui/skeleton"
import { DeletedLeadActionsMenu, DeletedLeadRowStatus, type DeletedLeadActions } from "./DeletedLeadActionsMenu"
import { DeletedLeadCountdown } from "./DeletedLeadCountdown"
import { DeletedLeadSelectBox } from "./DeletedLeadSelectBox"
import { DeletedLeadPeople } from "./DeletedLeadPerson"
import { selectableLeadIds, type DeletedLeadSelection } from "./deletedLeadBatch"
import { selectAllState } from "./DeletedLeadsTable"
import { auditActorLabel } from "./deletedLeadRules"
import type { DeletedLeadItem } from "./deletedLeadTypes"

export type DeletedLeadsMobileListProps = {
  items: DeletedLeadItem[]
  isLoading: boolean
  onOpen: (item: DeletedLeadItem) => void
  actions: DeletedLeadActions
  /** Seleção para restaurar em lote (também no celular). Sem ela, não há caixas. */
  selection?: DeletedLeadSelection
  /** Nome do time em cada item (página do cliente). */
  showTeamColumn?: boolean
}

/** Celular: cada lead vira um item com nome, prazo, quem excluiu e o menu de ações (alvo de 44 px). */
export function DeletedLeadsMobileList({
  items,
  isLoading,
  onOpen,
  actions,
  selection,
  showTeamColumn = false,
}: DeletedLeadsMobileListProps) {
  if (isLoading && items.length === 0) {
    return (
      <div className="flex flex-col gap-2 md:hidden" aria-hidden="true">
        {Array.from({ length: 4 }).map((_, index) => (
          <Skeleton key={index} className="h-28 w-full" />
        ))}
      </div>
    )
  }

  return (
    <>
      {selection ? (
        <div className="flex items-center gap-2 md:hidden">
          <DeletedLeadSelectBox
            checked={selectAllState(items, selection.selectedIds)}
            disabled={selectableLeadIds(items).length === 0}
            label="Selecionar todos os leads restauráveis da página"
            onToggle={selection.onToggleAll}
          />
          <span className="text-sm text-muted-foreground">Selecionar todos da página</span>
        </div>
      ) : null}
      <ul className="flex flex-col gap-2 md:hidden" aria-label="Leads excluídos">
        {items.map((item) => (
          <li key={item.id} className="flex flex-col gap-3 rounded-lg border border-border p-4">
            <div className="flex items-start gap-2">
              {selection ? (
                <DeletedLeadSelectBox
                  checked={selection.selectedIds.has(item.id)}
                  disabled={!item.canRestore}
                  label={`Selecionar ${item.name}`}
                  onToggle={() => selection.onToggle(item.id)}
                />
              ) : null}
              <button
                type="button"
                data-deleted-lead-trigger={item.id}
                className="flex min-h-11 min-w-0 flex-1 flex-col items-start gap-1 text-left focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                onClick={() => onOpen(item)}
              >
                <span className="font-medium">{item.name}</span>
                <span className="text-xs text-muted-foreground">{item.leadCode ?? "Sem código"}</span>
                {showTeamColumn ? <span className="text-xs text-muted-foreground">{item.teamName ?? "—"}</span> : null}
              </button>
              <DeletedLeadActionsMenu item={item} actions={actions} />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <DeletedLeadCountdown days={item.daysUntilPurge} verbose />
              <span className="text-muted-foreground">
                Excluído por {auditActorLabel(item.deletedByName, item.source)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <DeletedLeadPeople
                sdrName={item.sdrName}
                sdrAvatarUrl={item.sdrAvatarUrl}
                closerName={item.closerName}
                closerAvatarUrl={item.closerAvatarUrl}
              />
              <DeletedLeadRowStatus item={item} />
            </div>
          </li>
        ))}
      </ul>
    </>
  )
}
