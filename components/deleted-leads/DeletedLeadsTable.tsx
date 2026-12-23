"use client"

import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/reui/table"
import { Skeleton } from "@/components/reui/skeleton"
import { getLeadStatusLabel } from "@/lib/lead-status"
import { DeletedLeadActionsMenu, DeletedLeadRowStatus, type DeletedLeadActions } from "./DeletedLeadActionsMenu"
import { DeletedLeadCountdown } from "./DeletedLeadCountdown"
import { DeletedLeadPeople } from "./DeletedLeadPerson"
import { DeletedLeadSelectBox } from "./DeletedLeadSelectBox"
import { selectableLeadIds, type DeletedLeadSelection } from "./deletedLeadBatch"
import { AUDIT_SOURCE_LABELS, auditActorLabel, formatSaoPauloDateTime } from "./deletedLeadRules"
import { formatLeadPhone } from "./deletedLeadText"
import type { DeletedLeadItem, DeletedLeadSortDirection, DeletedLeadSortField } from "./deletedLeadTypes"

export type DeletedLeadsTableProps = {
  items: DeletedLeadItem[]
  sort: DeletedLeadSortField
  dir: DeletedLeadSortDirection
  onSortChange: (sort: DeletedLeadSortField, dir: DeletedLeadSortDirection) => void
  onOpen: (item: DeletedLeadItem) => void
  actions: DeletedLeadActions
  isLoading: boolean
  /** Rótulo do status. Padrão: status de estúdio. O backoffice passa os seus. */
  statusLabel?: (status: string) => string
  /** Seleção para restaurar em lote. Sem ela, a tabela não tem caixas. */
  selection?: DeletedLeadSelection
  /** Coluna "Time" (página do cliente). */
  showTeamColumn?: boolean
}

const SKELETON_ROWS = 6

export function DeletedLeadsTable(props: DeletedLeadsTableProps) {
  if (props.isLoading && props.items.length === 0) {
    return <DeletedLeadsTableSkeleton />
  }

  return (
    <div className="hidden overflow-x-auto rounded-lg border border-border md:block">
      <Table>
        <TableHeader className="whitespace-nowrap">
          <TableRow>
            {props.selection ? (
              <TableHead className="w-11 p-0">
                <DeletedLeadSelectBox
                  checked={selectAllState(props.items, props.selection.selectedIds)}
                  disabled={selectableLeadIds(props.items).length === 0}
                  label="Selecionar todos os leads restauráveis da página"
                  onToggle={props.selection.onToggleAll}
                />
              </TableHead>
            ) : null}
            <TableHead>Lead</TableHead>
            {props.showTeamColumn ? <TableHead>Time</TableHead> : null}
            <TableHead>Contato</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>SDR e closer</TableHead>
            <TableHead>Excluído por</TableHead>
            <SortableHead
              label="Excluído em"
              field="deletedAt"
              sort={props.sort}
              dir={props.dir}
              onSortChange={props.onSortChange}
            />
            <TableHead>Origem</TableHead>
            <SortableHead
              label="Expira em"
              field="purgeAfter"
              sort={props.sort}
              dir={props.dir}
              onSortChange={props.onSortChange}
            />
            <TableHead>
              <span className="sr-only">Ações</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {props.items.map((item) => (
            <DeletedLeadTableRow key={item.id} item={item} {...props} />
          ))}
        </TableBody>
      </Table>
    </div>
  )
}

/** Cabeçalho da seleção: marcado se todos os restauráveis da página estão marcados; parcial se alguns. */
export function selectAllState(items: DeletedLeadItem[], selectedIds: ReadonlySet<string>): boolean | "indeterminate" {
  const restorable = selectableLeadIds(items)
  const marked = restorable.filter((id) => selectedIds.has(id)).length
  if (restorable.length > 0 && marked === restorable.length) return true
  return marked > 0 ? "indeterminate" : false
}

type SortableHeadProps = {
  label: string
  field: DeletedLeadSortField
  sort: DeletedLeadSortField
  dir: DeletedLeadSortDirection
  onSortChange: DeletedLeadsTableProps["onSortChange"]
}

function SortableHead({ label, field, sort, dir, onSortChange }: SortableHeadProps) {
  const isActive = sort === field
  const Icon = !isActive ? ArrowUpDown : dir === "asc" ? ArrowUp : ArrowDown
  const nextDir: DeletedLeadSortDirection = isActive && dir === "desc" ? "asc" : "desc"
  const ariaSort = isActive ? (dir === "asc" ? "ascending" : "descending") : "none"

  return (
    <TableHead aria-sort={ariaSort}>
      <button
        type="button"
        className="inline-flex items-center gap-1 rounded-sm font-medium focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        onClick={() => onSortChange(field, nextDir)}
      >
        {label}
        <Icon aria-hidden="true" className="size-3.5 text-muted-foreground" />
      </button>
    </TableHead>
  )
}

type DeletedLeadTableRowProps = DeletedLeadsTableProps & { item: DeletedLeadItem }

function DeletedLeadTableRow({
  item,
  onOpen,
  actions,
  statusLabel = getLeadStatusLabel,
  selection,
  showTeamColumn = false,
}: DeletedLeadTableRowProps) {
  return (
    <TableRow>
      {selection ? (
        <TableCell className="w-11 p-0">
          <DeletedLeadSelectBox
            checked={selection.selectedIds.has(item.id)}
            disabled={!item.canRestore}
            label={`Selecionar ${item.name}`}
            onToggle={() => selection.onToggle(item.id)}
          />
        </TableCell>
      ) : null}
      <TableCell>
        <div className="flex flex-col gap-0.5">
          <button
            type="button"
            data-deleted-lead-trigger={item.id}
            className="w-fit text-left font-medium hover:underline focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
            onClick={() => onOpen(item)}
          >
            {item.name}
          </button>
          <span className="text-xs text-muted-foreground">{item.leadCode ?? "Sem código"}</span>
        </div>
      </TableCell>
      {showTeamColumn ? <TableCell className="text-sm">{item.teamName ?? "—"}</TableCell> : null}
      <TableCell>
        <div className="flex max-w-52 flex-col gap-0.5 text-sm">
          <span className="truncate" title={item.phone ?? undefined}>
            {item.phone ? formatLeadPhone(item.phone) : "—"}
          </span>
          <span className="truncate text-muted-foreground" title={item.email ?? undefined}>
            {item.email ?? ""}
          </span>
        </div>
      </TableCell>
      <TableCell>
        <span className="text-sm">{item.status ? statusLabel(item.status) : "—"}</span>
      </TableCell>
      <TableCell>
        <DeletedLeadPeople
          sdrName={item.sdrName}
          sdrAvatarUrl={item.sdrAvatarUrl}
          closerName={item.closerName}
          closerAvatarUrl={item.closerAvatarUrl}
        />
      </TableCell>
      <TableCell className="text-sm">{auditActorLabel(item.deletedByName, item.source)}</TableCell>
      <TableCell className="text-sm text-muted-foreground">{formatSaoPauloDateTime(item.deletedAt)}</TableCell>
      <TableCell className="text-sm">{item.source ? (AUDIT_SOURCE_LABELS[item.source] ?? "—") : "—"}</TableCell>
      <TableCell>
        <DeletedLeadCountdown days={item.daysUntilPurge} />
      </TableCell>
      <TableCell>
        <div className="flex items-center justify-end gap-2">
          <DeletedLeadRowStatus item={item} />
          <DeletedLeadActionsMenu item={item} actions={actions} />
        </div>
      </TableCell>
    </TableRow>
  )
}

export function DeletedLeadsTableSkeleton() {
  return (
    <div className="hidden flex-col gap-2 md:flex" aria-hidden="true">
      {Array.from({ length: SKELETON_ROWS }).map((_, index) => (
        <Skeleton key={index} className="h-12 w-full" />
      ))}
    </div>
  )
}
