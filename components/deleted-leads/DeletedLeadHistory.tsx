"use client"

import { Button } from "@/components/reui/button"
import { Skeleton } from "@/components/reui/skeleton"
import { historyLines, historyTitle } from "./deletedLeadHistoryText"
import { auditActorLabel, formatSaoPauloDateTime } from "./deletedLeadRules"
import type { DeletedLeadAuditEntry } from "./deletedLeadTypes"

export type DeletedLeadAuditState = {
  status: "loading" | "ready" | "error"
  entries: DeletedLeadAuditEntry[]
  error: string | null
}

export type DeletedLeadHistoryProps = {
  audit: DeletedLeadAuditState
  onRetry: () => void
  statusLabel: (status: string) => string
}

/** Linha do tempo do lead: criação, agendamentos, atividades, trocas e a exclusão. */
export function DeletedLeadHistory({ audit, onRetry, statusLabel }: DeletedLeadHistoryProps) {
  if (audit.status === "loading") {
    return (
      <div className="flex flex-col gap-2" aria-label="Carregando histórico" role="status">
        <Skeleton className="h-14 w-full" />
        <Skeleton className="h-14 w-full" />
      </div>
    )
  }

  if (audit.status === "error") {
    return (
      <div className="flex flex-col items-start gap-2">
        <p className="text-sm text-muted-foreground" role="alert">
          {audit.error ?? "Não foi possível carregar o histórico."}
        </p>
        <Button type="button" variant="outline" size="sm" className="max-lg:h-11" onClick={onRetry}>
          Tentar de novo
        </Button>
      </div>
    )
  }

  if (audit.entries.length === 0) {
    return <p className="text-sm text-muted-foreground">Nenhuma movimentação registrada.</p>
  }

  return (
    <section aria-labelledby="deleted-lead-timeline-title" className="flex flex-col gap-3">
      <h3 id="deleted-lead-timeline-title" className="text-sm font-semibold">
        Histórico
      </h3>
      <ol className="flex flex-col gap-4">
        {audit.entries.map((entry) => (
          <DeletedLeadHistoryEntry key={entry.id} entry={entry} statusLabel={statusLabel} />
        ))}
      </ol>
    </section>
  )
}

function DeletedLeadHistoryEntry({ entry, statusLabel }: { entry: DeletedLeadAuditEntry; statusLabel: (status: string) => string }) {
  const lines = historyLines(entry, statusLabel)
  return (
    <li className="flex flex-col gap-1 border-l border-border pl-3">
      <span className="text-sm font-medium">{historyTitle(entry)}</span>
      <span className="text-xs text-muted-foreground">
        {formatSaoPauloDateTime(entry.createdAt)} · {auditActorLabel(entry.actorName, entry.source)}
      </span>
      {lines.length > 0 ? (
        <ul className="flex flex-col gap-0.5 text-xs text-muted-foreground">
          {lines.map((line, index) => (
            <li key={`${index}-${line}`} className="whitespace-pre-line [overflow-wrap:anywhere]">
              {line}
            </li>
          ))}
        </ul>
      ) : null}
    </li>
  )
}
