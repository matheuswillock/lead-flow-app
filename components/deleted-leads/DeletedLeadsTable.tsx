"use client"

import { ArrowDown, ArrowUp, ArrowUpDown, MoreHorizontal, RotateCcw, Trash2 } from "lucide-react"
import { Button } from "@/components/reui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/reui/dropdown-menu"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/reui/table"
import { Skeleton } from "@/components/reui/skeleton"
import { getLeadStatusLabel } from "@/lib/lead-status"
import { DeletedLeadCountdown } from "./DeletedLeadCountdown"
import { DeletedLeadSelectBox } from "./DeletedLeadSelectBox"
import { selectableLeadIds, type DeletedLeadSelection } from "./deletedLeadBatch"
import { AUDIT_SOURCE_LABELS, auditActorLabel, formatSaoPauloDateTime } from "./deletedLeadRules"
import type { DeletedLeadItem, DeletedLeadSortDirection, DeletedLeadSortField } from "./deletedLeadTypes"

export type DeletedLeadsTableProps = {
  items: DeletedLeadItem[]
  sort: DeletedLeadSortField
  dir: DeletedLeadSortDirection
  onSortChange: (sort: DeletedLeadSortField, dir: DeletedLeadSortDirection) => void
  onOpen: (item: DeletedLeadItem) => void
  onRestore: (item: DeletedLeadItem) => void
  /** Sem `onPurge` não há menu de ações nem "Excluir definitivamente" (backoffice). */
  onPurge?: (item: DeletedLeadItem) => void
  /** Id do lead que está sendo restaurado agora (botão em carregamento). */
  restoringId: string | null
  /** Pausa de exclusões ativa: a exclusão definitiva fica indisponível. */
  purgeBlocked: boolean
  /** Horário de liberação, já formatado, para o aviso do item bloqueado. */
  purgeBlockedUntil: string | null
  isLoading: boolean
  /** Rótulo do status. Padrão: status de estúdio. O backoffice passa os seus. */
  statusLabel?: (status: string) => string
  /** Seleção para restaurar em lote. Sem ela, a tabela não tem caixas. */
  selection?: DeletedLeadSelection
  /** Coluna "Time" (página do cliente). */
  showTeamColumn?: boolean
  /** Restaura o time excluído. Sem ele, a linha mostra só "Time excluído". */
  onRestoreTeam?: (item: DeletedLeadItem) => void
  restoringTeamId?: string | null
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
            <TableHead>Ações</TableHead>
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
  onRestore,
  onPurge,
  restoringId,
  purgeBlocked,
  purgeBlockedUntil,
  statusLabel = getLeadStatusLabel,
  selection,
  showTeamColumn = false,
  onRestoreTeam,
  restoringTeamId = null,
}: DeletedLeadTableRowProps) {
  const isRestoring = restoringId === item.id
  const sdrText = `SDR: ${item.sdrName ?? "—"}`
  const closerText = `Closer: ${item.closerName ?? "—"}`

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
            {item.phone ?? "—"}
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
        <div className="flex max-w-44 flex-col gap-0.5 text-sm">
          <span className="truncate" title={sdrText}>
            {sdrText}
          </span>
          <span className="truncate text-muted-foreground" title={closerText}>
            {closerText}
          </span>
        </div>
      </TableCell>
      <TableCell className="text-sm">{auditActorLabel(item.deletedByName, item.source)}</TableCell>
      <TableCell className="text-sm text-muted-foreground">{formatSaoPauloDateTime(item.deletedAt)}</TableCell>
      <TableCell className="text-sm">{item.source ? (AUDIT_SOURCE_LABELS[item.source] ?? "—") : "—"}</TableCell>
      <TableCell>
        <DeletedLeadCountdown days={item.daysUntilPurge} />
      </TableCell>
      <TableCell>
        <div className="flex items-center justify-end gap-2">
          <DeletedLeadRowStatus item={item} onRestoreTeam={onRestoreTeam} restoringTeamId={restoringTeamId} />
          {item.canRestore ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="max-lg:h-11"
              disabled={isRestoring}
              aria-busy={isRestoring}
              onClick={() => onRestore(item)}
            >
              <RotateCcw data-icon="inline-start" aria-hidden="true" />
              Restaurar
            </Button>
          ) : null}
          {onPurge ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="max-lg:size-11"
                  aria-label={`Mais ações para ${item.name}`}
                >
                  <MoreHorizontal aria-hidden="true" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem
                  variant="destructive"
                  disabled={purgeBlocked}
                  onClick={() => onPurge(item)}
                >
                  <Trash2 aria-hidden="true" />
                  Excluir definitivamente
                </DropdownMenuItem>
                {purgeBlocked ? (
                  <p className="px-1.5 pt-1 text-xs text-muted-foreground">
                    Disponível após {purgeBlockedUntil ?? "a pausa"}.
                  </p>
                ) : null}
              </DropdownMenuContent>
            </DropdownMenu>
          ) : null}
        </div>
      </TableCell>
    </TableRow>
  )
}

export type DeletedLeadRowStatusProps = {
  item: DeletedLeadItem
  /** Com esta ação, o time excluído ganha o botão "Restaurar time" (backoffice). */
  onRestoreTeam?: (item: DeletedLeadItem) => void
  restoringTeamId?: string | null
}

/** Mesclado e time excluído não podem ser restaurados: o motivo aparece no lugar do botão. */
export function DeletedLeadRowStatus({ item, onRestoreTeam, restoringTeamId = null }: DeletedLeadRowStatusProps) {
  if (item.merged) {
    return (
      <span className="text-xs text-muted-foreground">
        Mesclado em {item.mergedIntoLeadCode ?? "outro lead"}
      </span>
    )
  }
  if (item.teamDeleted) {
    if (onRestoreTeam && item.teamId) {
      const isRestoringTeam = restoringTeamId === item.teamId
      return (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="max-lg:h-11"
          disabled={isRestoringTeam}
          aria-busy={isRestoringTeam}
          onClick={() => onRestoreTeam(item)}
        >
          <RotateCcw data-icon="inline-start" aria-hidden="true" />
          Restaurar time
        </Button>
      )
    }
    return <span className="text-xs text-muted-foreground">Time excluído</span>
  }
  return null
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
