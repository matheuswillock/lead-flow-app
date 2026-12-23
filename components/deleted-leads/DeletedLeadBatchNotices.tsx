"use client"

import { RotateCcw } from "lucide-react"
import { Button } from "@/components/reui/button"
import type { BatchRestoreSummary } from "./deletedLeadBatch"

export function restoreCountLabel(count: number): string {
  return count === 1 ? "Restaurar 1 lead" : `Restaurar ${count} leads`
}

export type BatchSelectionBarProps = {
  count: number
  busy: boolean
  onRestore: () => void
}

/** Barra de seleção: o botão do lote é o gatilho do diálogo, e o foco volta a ele ao fechar. */
export function BatchSelectionBar({ count, busy, onRestore }: BatchSelectionBarProps) {
  return (
    <div
      role="region"
      aria-label="Restauração em lote"
      className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card p-3"
    >
      <span className="text-sm">{count === 1 ? "1 lead selecionado" : `${count} leads selecionados`}</span>
      <Button type="button" data-deleted-leads-batch-trigger className="max-lg:h-11" disabled={busy} aria-busy={busy} onClick={onRestore}>
        <RotateCcw data-icon="inline-start" aria-hidden="true" />
        {restoreCountLabel(count)}
      </Button>
    </div>
  )
}

export type BatchSummaryNoticeProps = {
  summary: BatchRestoreSummary
  /** Nome de cada lead da seleção, para a lista de falhas. */
  namesById: Record<string, string>
  onClose: () => void
}

/** Resumo do lote: diz quantos voltaram e lista os que não voltaram, com o motivo. */
export function BatchSummaryNotice({ summary, namesById, onClose }: BatchSummaryNoticeProps) {
  return (
    <div
      role={summary.outcome === "all_restored" ? "status" : "alert"}
      className="flex flex-col gap-2 rounded-lg border border-border p-3 text-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-medium">{summary.title}</span>
        <Button type="button" variant="ghost" size="sm" className="max-lg:h-11" onClick={onClose}>
          Fechar aviso
        </Button>
      </div>
      {summary.failures.length > 0 ? (
        <ul className="flex flex-col gap-1">
          {summary.failures.map((failure) => (
            <li key={failure.leadId}>
              <span className="font-medium">{namesById[failure.leadId] ?? "Lead"}:</span> {failure.message}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}
