"use client"

import { RotateCcw } from "lucide-react"
import { Button } from "@/components/reui/button"
import { Skeleton } from "@/components/reui/skeleton"
import { DeletedLeadCountdown } from "./DeletedLeadCountdown"
import { DeletedLeadSelectBox } from "./DeletedLeadSelectBox"
import { DeletedLeadRowStatus } from "./DeletedLeadsTable"
import { selectableLeadIds, type DeletedLeadSelection } from "./deletedLeadBatch"
import { selectAllState } from "./DeletedLeadsTable"
import { auditActorLabel } from "./deletedLeadRules"
import type { DeletedLeadItem } from "./deletedLeadTypes"

export type DeletedLeadsMobileListProps = {
  items: DeletedLeadItem[]
  isLoading: boolean
  onOpen: (item: DeletedLeadItem) => void
  onRestore: (item: DeletedLeadItem) => void
  restoringId: string | null
  /** Seleção para restaurar em lote (também no celular). Sem ela, não há caixas. */
  selection?: DeletedLeadSelection
  /** Nome do time em cada item (página do cliente). */
  showTeamColumn?: boolean
  onRestoreTeam?: (item: DeletedLeadItem) => void
  restoringTeamId?: string | null
}

/** Celular: cada lead vira um item com nome, prazo, quem excluiu e Restaurar (alvo de 44 px). */
export function DeletedLeadsMobileList({
  items,
  isLoading,
  onOpen,
  onRestore,
  restoringId,
  selection,
  showTeamColumn = false,
  onRestoreTeam,
  restoringTeamId = null,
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
                className="flex flex-col items-start gap-1 text-left focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                onClick={() => onOpen(item)}
              >
                <span className="font-medium">{item.name}</span>
                <span className="text-xs text-muted-foreground">{item.leadCode ?? "Sem código"}</span>
                {showTeamColumn ? <span className="text-xs text-muted-foreground">{item.teamName ?? "—"}</span> : null}
              </button>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <DeletedLeadCountdown days={item.daysUntilPurge} verbose />
              <span className="text-muted-foreground">
                Excluído por {auditActorLabel(item.deletedByName, item.source)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <DeletedLeadRowStatus item={item} onRestoreTeam={onRestoreTeam} restoringTeamId={restoringTeamId} />
              {item.canRestore ? (
                <Button
                  type="button"
                  variant="outline"
                  className="ml-auto h-11"
                  disabled={restoringId === item.id}
                  aria-busy={restoringId === item.id}
                  onClick={() => onRestore(item)}
                >
                  <RotateCcw data-icon="inline-start" aria-hidden="true" />
                  Restaurar
                </Button>
              ) : null}
            </div>
          </li>
        ))}
      </ul>
    </>
  )
}
