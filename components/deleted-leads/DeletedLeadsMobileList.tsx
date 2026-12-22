"use client"

import { RotateCcw } from "lucide-react"
import { Button } from "@/components/reui/button"
import { Skeleton } from "@/components/reui/skeleton"
import { DeletedLeadCountdown } from "./DeletedLeadCountdown"
import { DeletedLeadRowStatus } from "./DeletedLeadsTable"
import { auditActorLabel } from "./deletedLeadRules"
import type { DeletedLeadItem } from "./deletedLeadTypes"

export type DeletedLeadsMobileListProps = {
  items: DeletedLeadItem[]
  isLoading: boolean
  onOpen: (item: DeletedLeadItem) => void
  onRestore: (item: DeletedLeadItem) => void
  restoringId: string | null
}

/** Celular: cada lead vira um item com nome, prazo, quem excluiu e Restaurar (alvo de 44 px). */
export function DeletedLeadsMobileList({ items, isLoading, onOpen, onRestore, restoringId }: DeletedLeadsMobileListProps) {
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
    <ul className="flex flex-col gap-2 md:hidden" aria-label="Leads excluídos">
      {items.map((item) => (
        <li key={item.id} className="flex flex-col gap-3 rounded-lg border border-border p-4">
          <button
            type="button"
            className="flex flex-col items-start gap-1 text-left focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
            onClick={() => onOpen(item)}
          >
            <span className="font-medium">{item.name}</span>
            <span className="text-xs text-muted-foreground">{item.leadCode ?? "Sem código"}</span>
          </button>
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <DeletedLeadCountdown days={item.daysUntilPurge} />
            <span className="text-muted-foreground">
              Excluído por {auditActorLabel(item.deletedByName, item.source)}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <DeletedLeadRowStatus item={item} />
            {item.canRestore ? (
              <Button
                type="button"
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
  )
}
