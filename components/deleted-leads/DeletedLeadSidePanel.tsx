"use client"

import { RotateCcw, Trash2 } from "lucide-react"
import { Button } from "@/components/reui/button"
import { Separator } from "@/components/reui/separator"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/reui/sheet"
import { Skeleton } from "@/components/reui/skeleton"
import { getLeadStatusLabel } from "@/lib/lead-status"
import { DeletedLeadCountdown } from "./DeletedLeadCountdown"
import { DeletedLeadRowStatus } from "./DeletedLeadsTable"
import {
  AUDIT_SOURCE_LABELS,
  auditActorLabel,
  auditChangedFieldLabel,
  auditEventLabel,
  formatSaoPauloDateTime,
} from "./deletedLeadRules"
import type { DeletedLeadAuditEntry, DeletedLeadAuditValues, DeletedLeadItem } from "./deletedLeadTypes"

export type DeletedLeadAuditState = {
  status: "loading" | "ready" | "error"
  entries: DeletedLeadAuditEntry[]
  error: string | null
}

export type DeletedLeadSidePanelProps = {
  item: DeletedLeadItem | null
  open: boolean
  onOpenChange: (open: boolean) => void
  audit: DeletedLeadAuditState
  onRetryAudit: () => void
  restoring: boolean
  purgeBlocked: boolean
  purgeBlockedUntil: string | null
  onRestore: (item: DeletedLeadItem) => void
  /** Sem `onPurge` o painel não mostra "Excluir definitivamente" (backoffice). */
  onPurge?: (item: DeletedLeadItem) => void
  /** Rótulo do status. Padrão: status de estúdio. */
  statusLabel?: (status: string) => string
}

export function DeletedLeadSidePanel(props: DeletedLeadSidePanelProps) {
  const { item, open, onOpenChange } = props
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-md">
        {item ? <DeletedLeadPanelBody {...props} item={item} /> : <SheetHeader><SheetTitle className="sr-only">Lead excluído</SheetTitle></SheetHeader>}
      </SheetContent>
    </Sheet>
  )
}

type DeletedLeadPanelBodyProps = DeletedLeadSidePanelProps & { item: DeletedLeadItem }

function DeletedLeadPanelBody({
  item,
  audit,
  onRetryAudit,
  restoring,
  purgeBlocked,
  purgeBlockedUntil,
  onRestore,
  onPurge,
  statusLabel = getLeadStatusLabel,
}: DeletedLeadPanelBodyProps) {
  return (
    <div className="flex flex-col gap-5 p-4">
      <SheetHeader className="p-0">
        <SheetTitle className="text-xl">{item.name}</SheetTitle>
        <SheetDescription>{item.leadCode ?? "Sem código"}</SheetDescription>
      </SheetHeader>

      <DeletedLeadDetails item={item} statusLabel={statusLabel} />

      <div className="flex flex-wrap items-center gap-2">
        {item.canRestore ? (
          <Button type="button" className="max-lg:h-11" disabled={restoring} aria-busy={restoring} onClick={() => onRestore(item)}>
            <RotateCcw data-icon="inline-start" aria-hidden="true" />
            Restaurar
          </Button>
        ) : (
          <DeletedLeadRowStatus item={item} />
        )}
        {onPurge ? (
          <>
            <Button
              type="button"
              variant="destructive"
              className="max-lg:h-11"
              disabled={purgeBlocked}
              onClick={() => onPurge(item)}
            >
              <Trash2 data-icon="inline-start" aria-hidden="true" />
              Excluir definitivamente
            </Button>
            {purgeBlocked ? (
              <p className="w-full text-xs text-muted-foreground">
                Disponível após {purgeBlockedUntil ?? "a pausa"}.
              </p>
            ) : null}
          </>
        ) : null}
      </div>

      <Separator />

      <DeletedLeadTimeline audit={audit} onRetry={onRetryAudit} />
    </div>
  )
}

function DeletedLeadDetails({ item, statusLabel }: { item: DeletedLeadItem; statusLabel: (status: string) => string }) {
  const rows: Array<[string, string]> = [
    ["Contato", [item.phone, item.email].filter(Boolean).join(" · ") || "—"],
    ["Status", item.status ? statusLabel(item.status) : "—"],
    ["SDR", item.sdrName ?? "—"],
    ["Closer", item.closerName ?? "—"],
    ["Time", item.teamName ?? "—"],
    ["Excluído por", auditActorLabel(item.deletedByName, item.source)],
    ["Excluído em", formatSaoPauloDateTime(item.deletedAt)],
    ["Origem", item.source ? (AUDIT_SOURCE_LABELS[item.source] ?? "—") : "—"],
  ]
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm text-muted-foreground">Expira em</span>
        <DeletedLeadCountdown days={item.daysUntilPurge} />
      </div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
        {rows.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="min-w-0 break-words">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

/** Nomes de campo em português. Campo fora desta lista não aparece: não mostramos chave técnica. */
const FIELD_LABELS: Readonly<Record<string, string>> = {
  name: "Nome",
  phone: "Telefone",
  email: "E-mail",
  status: "Status",
  cnpj: "CNPJ",
  meetingDate: "Data da reunião",
  notes: "Notas",
}

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/

function DeletedLeadTimeline({ audit, onRetry }: { audit: DeletedLeadAuditState; onRetry: () => void }) {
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
          <li key={entry.id} className="flex flex-col gap-1 border-l border-border pl-3">
            <span className="text-sm font-medium">{auditEventLabel(entry.event, entry.area)}</span>
            <span className="text-xs text-muted-foreground">
              {formatSaoPauloDateTime(entry.createdAt)} · {auditActorLabel(entry.actorName, entry.source)}
            </span>
            <AuditChanges before={entry.before} after={entry.after} changedFields={entry.changedFields} />
          </li>
        ))}
      </ol>
    </section>
  )
}

function AuditChanges({
  before,
  after,
  changedFields,
}: {
  before: DeletedLeadAuditValues | null
  after: DeletedLeadAuditValues | null
  changedFields: string[]
}) {
  const scalarKeys = Object.keys(after ?? before ?? {}).filter((key) => FIELD_LABELS[key] !== undefined && changedFields.includes(key))
  const idLines = changedFields.map((field) => auditChangedFieldLabel(field)).filter((line): line is string => line !== null)
  if (scalarKeys.length === 0 && idLines.length === 0) return null

  return (
    <ul className="flex flex-col gap-0.5 text-xs text-muted-foreground">
      {idLines.map((line) => (
        <li key={line}>{line}</li>
      ))}
      {scalarKeys.map((key) => (
        <li key={key}>
          {FIELD_LABELS[key]}: {formatValue(key, before?.[key])} → {formatValue(key, after?.[key])}
        </li>
      ))}
    </ul>
  )
}

/** Valor em texto legível: status vira o nome da etapa, data ISO vira dd/mm/aaaa hh:mm de São Paulo. */
function formatValue(key: string, value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined || value === "") return "—"
  if (typeof value === "boolean") return value ? "Sim" : "Não"
  if (key === "status") return getLeadStatusLabel(String(value))
  if (typeof value === "string" && ISO_DATE_PATTERN.test(value)) return formatSaoPauloDateTime(value)
  return String(value)
}
