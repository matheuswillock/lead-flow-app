"use client"

import { useCallback, useMemo, useState, type MouseEvent as ReactMouseEvent } from "react"
import { type ColumnDef, useTable } from "@tanstack/react-table"
import type { DateRange } from "react-day-picker"
import {
  DataGrid,
  DataGridContainer,
  dataGridFeatures,
  type DataGridFeatures,
} from "@/components/reui/data-grid/data-grid"
import { DataGridScrollArea } from "@/components/reui/data-grid/data-grid-scroll-area"
import { DataGridTable } from "@/components/reui/data-grid/data-grid-table"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Badge } from "@/components/reui/badge"
import { Button } from "@/components/reui/button"
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
} from "@/components/reui/pagination"
import { NativeSelect, NativeSelectOption } from "@/components/reui/native-select"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/reui/select"
import { Skeleton } from "@/components/reui/skeleton"
import {
  ChevronFirstIcon,
  ChevronLastIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
} from "lucide-react"
import type { TeamMcpGrantItem } from "../services/mcpIntegrationService"
import {
  clientDisplayName,
  formatDateTimePtBr,
  formatLastUsedRelative,
  memberDisplayName,
  memberRoleLabel,
  sortGrantsByLastUse,
} from "../utils/mcpGrantsView"
import {
  ALL_ROLES,
  PAGE_SIZE_OPTIONS,
  filterMemberGrants,
  pageCountOf,
  paginate,
} from "../utils/mcpMembersTable"
import { McpDateFilter } from "./McpDateFilter"
import { McpEmptyState } from "./McpEmptyState"
import { McpRevokeDialog } from "./McpRevokeDialog"

type McpMembersPanelProps = {
  grants: TeamMcpGrantItem[]
  loading: boolean
  error: string | null
  revokingId: string | null
  onReload: () => void
  onRevoke: (grantId: string) => Promise<void>
  onShowInstall: () => void
}

const ROLE_OPTIONS = [ALL_ROLES, "Manager", "Backoffice", "SDR", "Closer", "Operador"] as const

function initialsOf(grant: TeamMcpGrantItem): string {
  return memberDisplayName(grant)
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("")
}

export function McpMembersPanel({
  grants,
  loading,
  error,
  revokingId,
  onReload,
  onRevoke,
  onShowInstall,
}: McpMembersPanelProps) {
  const [role, setRole] = useState<string>(ALL_ROLES)
  const [connectedDate, setConnectedDate] = useState<DateRange | undefined>()
  const [usedDate, setUsedDate] = useState<DateRange | undefined>()
  const [pageIndex, setPageIndex] = useState(0)
  const [pageSize, setPageSize] = useState<number>(PAGE_SIZE_OPTIONS[0])

  const rows = useMemo(
    () =>
      filterMemberGrants(sortGrantsByLastUse(grants), {
        role,
        connectedAt: connectedDate,
        lastUsedAt: usedDate,
      }),
    [grants, role, connectedDate, usedDate]
  )

  const pageCount = pageCountOf(rows.length, pageSize)
  const currentPage = Math.min(pageIndex, pageCount - 1)
  const pageRows = useMemo(() => paginate(rows, currentPage, pageSize), [rows, currentPage, pageSize])
  const rangeStart = rows.length === 0 ? 0 : currentPage * pageSize + 1
  const rangeEnd = Math.min((currentPage + 1) * pageSize, rows.length)

  const columns = useMemo<ColumnDef<DataGridFeatures, TeamMcpGrantItem>[]>(
    () => [
      {
        id: "membro",
        header: "Membro",
        accessorFn: (grant) => memberDisplayName(grant),
        cell: ({ row }) => (
          <div className="flex min-w-0 items-center gap-3">
            <Avatar className="size-8 shrink-0">
              <AvatarFallback>{initialsOf(row.original)}</AvatarFallback>
            </Avatar>
            <div className="min-w-0">
              <p className="truncate font-medium text-foreground">{memberDisplayName(row.original)}</p>
              {row.original.profileEmail && row.original.profileName && (
                <p className="truncate text-xs text-muted-foreground">{row.original.profileEmail}</p>
              )}
            </div>
          </div>
        ),
        size: 260,
        enableSorting: false,
      },
      {
        id: "funcao",
        header: "Função",
        accessorFn: (grant) => memberRoleLabel(grant),
        cell: ({ row }) => <Badge variant="outline">{memberRoleLabel(row.original)}</Badge>,
        size: 130,
        enableSorting: false,
      },
      {
        id: "assistente",
        header: "Assistente",
        accessorFn: (grant) => clientDisplayName(grant),
        cell: ({ row }) => <span className="break-words">{clientDisplayName(row.original)}</span>,
        size: 150,
        enableSorting: false,
      },
      {
        id: "conectado",
        header: "Conectado em",
        accessorFn: (grant) => grant.createdAt,
        cell: ({ row }) => <span className="tabular-nums">{formatDateTimePtBr(row.original.createdAt)}</span>,
        size: 170,
        enableSorting: false,
      },
      {
        id: "ultimoUso",
        header: "Último uso",
        accessorFn: (grant) => grant.lastUsedAt ?? "",
        cell: ({ row }) => (
          <div className="min-w-0">
            <p className="tabular-nums text-foreground">{formatLastUsedRelative(row.original.lastUsedAt)}</p>
            {row.original.lastUsedAt && (
              <p className="tabular-nums text-xs text-muted-foreground">
                {formatDateTimePtBr(row.original.lastUsedAt)}
              </p>
            )}
          </div>
        ),
        size: 170,
        enableSorting: false,
      },
      {
        id: "acoes",
        header: () => <span className="block text-right">Ações</span>,
        cell: ({ row }) => (
          <div className="flex justify-end">
            <McpRevokeDialog
              clientName={clientDisplayName(row.original)}
              disabled={revokingId === row.original.id}
              revoking={revokingId === row.original.id}
              onConfirm={() => onRevoke(row.original.id)}
            />
          </div>
        ),
        size: 150,
        enableSorting: false,
      },
    ],
    [revokingId, onRevoke]
  )

  const table = useTable({
    features: dataGridFeatures,
    columns,
    data: pageRows,
    getRowId: (grant: TeamMcpGrantItem) => grant.id,
    manualPagination: true,
  })

  const changeRole = (value: string) => {
    setRole(value)
    setPageIndex(0)
  }

  const changePageSize = (value: string) => {
    setPageSize(Number(value))
    setPageIndex(0)
  }

  const goToPage = useCallback(
    (index: number) => (event: ReactMouseEvent) => {
      event.preventDefault()
      setPageIndex(index)
    },
    []
  )

  return (
    <section aria-labelledby="mcp-members-heading" className="space-y-4">
      <div className="space-y-1">
        <h2 id="mcp-members-heading" className="text-base font-semibold">
          Membros com assistentes conectados
        </h2>
        <p className="text-pretty text-sm text-muted-foreground">
          Veja quem conectou um assistente ao time, quando conectou e quando usou pela última vez.
        </p>
      </div>

      {loading && (
        <div className="space-y-2">
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
      )}

      {!loading && error && (
        <div className="flex items-center justify-between gap-3 rounded-md bg-destructive/10 p-3 text-sm text-destructive">
          <span>{error}</span>
          <Button type="button" size="sm" variant="outline" onClick={onReload}>
            Tentar novamente
          </Button>
        </div>
      )}

      {!loading && !error && grants.length === 0 && <McpEmptyState onShowInstall={onShowInstall} />}

      {!loading && !error && grants.length > 0 && (
        <DataGrid
          table={table}
          recordCount={rows.length}
          emptyMessage="Nenhum membro encontrado com esses filtros."
        >
          <div className="flex flex-col gap-3 md:flex-row md:flex-wrap md:items-end">
            <div className="flex flex-col gap-1">
              <span className="text-xs text-muted-foreground">Função</span>
              <Select value={role} onValueChange={changeRole}>
                <SelectTrigger aria-label="Filtrar por função" className="w-44">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ROLE_OPTIONS.map((option) => (
                    <SelectItem key={option} value={option}>
                      {option === ALL_ROLES ? "Todas as funções" : option}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <McpDateFilter label="Conectado em" value={connectedDate} onChange={setConnectedDate} />
            <McpDateFilter label="Último uso" value={usedDate} onChange={setUsedDate} />
          </div>

          <div className="hidden md:block">
            <DataGridContainer>
              <DataGridScrollArea>
                <DataGridTable />
              </DataGridScrollArea>
            </DataGridContainer>
          </div>

          <ul className="divide-y border-y md:hidden">
            {pageRows.length === 0 && (
              <li className="py-4 text-sm text-muted-foreground">Nenhum membro encontrado com esses filtros.</li>
            )}
            {pageRows.map((grant) => (
              <li key={grant.id} className="space-y-3 py-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <p className="break-words font-medium text-foreground">{memberDisplayName(grant)}</p>
                    <p className="text-sm text-muted-foreground">{clientDisplayName(grant)}</p>
                  </div>
                  <Badge variant="outline">{memberRoleLabel(grant)}</Badge>
                </div>
                <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-xs">
                  <dt className="text-muted-foreground">Conectado em</dt>
                  <dd className="tabular-nums text-foreground">{formatDateTimePtBr(grant.createdAt)}</dd>
                  <dt className="text-muted-foreground">Último uso</dt>
                  <dd className="tabular-nums text-foreground">
                    {formatLastUsedRelative(grant.lastUsedAt)}
                    {grant.lastUsedAt && ` · ${formatDateTimePtBr(grant.lastUsedAt)}`}
                  </dd>
                </dl>
                <div className="flex justify-end">
                  <McpRevokeDialog
                    clientName={clientDisplayName(grant)}
                    disabled={revokingId === grant.id}
                    revoking={revokingId === grant.id}
                    onConfirm={() => onRevoke(grant.id)}
                  />
                </div>
              </li>
            ))}
          </ul>

          <Pagination>
            <PaginationContent className="w-full justify-between">
              <PaginationItem className="flex items-center gap-2">
                <span className="whitespace-nowrap text-sm text-muted-foreground">Linhas por página</span>
                <NativeSelect
                  aria-label="Linhas por página"
                  className="w-18"
                  value={String(pageSize)}
                  onChange={(event) => changePageSize(event.target.value)}
                >
                  {PAGE_SIZE_OPTIONS.map((size) => (
                    <NativeSelectOption key={size} value={String(size)}>
                      {size}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </PaginationItem>
              <PaginationItem className="flex items-center gap-3">
                <span className="whitespace-nowrap text-sm tabular-nums text-muted-foreground">
                  {rangeStart}–{rangeEnd} de {rows.length}
                </span>
                <div className="flex gap-1">
                  <PaginationLink
                    href="#"
                    size="icon"
                    aria-label="Primeira página"
                    aria-disabled={currentPage === 0}
                    onClick={goToPage(0)}
                  >
                    <ChevronFirstIcon className="size-4" />
                  </PaginationLink>
                  <PaginationLink
                    href="#"
                    size="icon"
                    aria-label="Página anterior"
                    aria-disabled={currentPage === 0}
                    onClick={goToPage(Math.max(currentPage - 1, 0))}
                  >
                    <ChevronLeftIcon className="size-4" />
                  </PaginationLink>
                  <PaginationLink
                    href="#"
                    size="icon"
                    aria-label="Próxima página"
                    aria-disabled={currentPage >= pageCount - 1}
                    onClick={goToPage(Math.min(currentPage + 1, pageCount - 1))}
                  >
                    <ChevronRightIcon className="size-4" />
                  </PaginationLink>
                  <PaginationLink
                    href="#"
                    size="icon"
                    aria-label="Última página"
                    aria-disabled={currentPage >= pageCount - 1}
                    onClick={goToPage(pageCount - 1)}
                  >
                    <ChevronLastIcon className="size-4" />
                  </PaginationLink>
                </div>
              </PaginationItem>
            </PaginationContent>
          </Pagination>
        </DataGrid>
      )}
    </section>
  )
}
