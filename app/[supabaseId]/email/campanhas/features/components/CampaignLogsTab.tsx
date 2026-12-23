"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { Tag } from "lucide-react"
import { toast } from "@/components/smoothui/toast"
import { Button } from "@/components/reui/button"
import { Badge } from "@/components/reui/badge"
import { Skeleton } from "@/components/reui/skeleton"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/reui/table"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/reui/dialog"
import { Separator } from "@/components/reui/separator"
import { HeaderFiltersBar } from "@/app/[supabaseId]/components/header-filters/HeaderFiltersBar"
import { MULTI_ANY_OF_OPERATOR } from "@/app/[supabaseId]/components/header-filters/filterPtBrLocale"
import {
  buildSemanticBadgeOptions,
  renderSemanticSelectionValue,
  type SemanticTone,
} from "@/app/[supabaseId]/components/header-filters/filterOptionRenderers"
import { useSyncedFilterQuery } from "@/app/[supabaseId]/components/header-filters/useSyncedFilterQuery"
import { extractActivePathKeys } from "@/app/[supabaseId]/components/header-filters/adapters/adapterHelpers"
import {
  campaignLogsStateToFilterQuery,
  filterQueryToCampaignLogsStatuses,
} from "@/app/[supabaseId]/components/header-filters/adapters/campanhasFilterAdapter"
import type { FilterField, FilterQuery } from "@/components/reui/filters/filters-types"
import { CampanhasService } from "../services/CampanhasService"
import type {
  CampaignEmailLog,
  CampaignLogDetail,
} from "../context/CampanhasTypes"
import { useTeamContext } from "@/app/context/TeamContext"
import { useTimezone } from "@/app/context/TimezoneContext"
import { formatIntimezone } from "@/lib/dates"
import { useParams } from "next/navigation"
import {
  EMAIL_LOG_STATUS_FILTER_OPTIONS,
  resolveEmailLogStatusBadge,
} from "@/lib/email/email-log-status-badge"

const service = new CampanhasService()

const EVENT_LABELS: Record<string, string> = {
  sent: "Enviado",
  delivered: "Entregue",
  opened: "Aberto",
  clicked: "Clicado",
  bounced: "Bounce",
  complained: "Reclamação",
  delivery_delayed: "Atraso na entrega",
  unsubscribed: "Descadastrado",
  failed: "Falhou",
  suppressed: "Recusado",
}

const LOG_STATUS_TONES: Record<string, SemanticTone> = {
  queued: "neutral",
  sent: "info",
  delivered: "success",
  opened: "success",
  clicked: "info",
  bounced: "danger",
  complained: "danger",
  failed: "danger",
  suppressed: "warning",
}

const STATUS_FILTER_OPTIONS = EMAIL_LOG_STATUS_FILTER_OPTIONS.map((opt) => ({
  ...opt,
  tone: LOG_STATUS_TONES[opt.value] ?? ("neutral" as SemanticTone),
}))

function getAudienceLabel(log: CampaignEmailLog): string {
  if (log.dispatch?.radarSegmentSlug) return `Segmento Radar: ${log.dispatch.radarSegmentSlug}`
  if (log.dispatch?.contactListName) return log.dispatch.contactListName
  return "—"
}

function statusKey(statuses: string[]): string {
  return [...statuses].sort().join(",")
}

type CampaignLogsTabProps = {
  campaignId: string
  /** Assinatura de progresso — quando muda, força refresh preservando filtros/página. */
  dispatchProgressKey?: string
}

export function CampaignLogsTab({ campaignId, dispatchProgressKey }: CampaignLogsTabProps) {
  const params = useParams<{ supabaseId: string }>()
  const supabaseId = params.supabaseId
  const { activeTeamId } = useTeamContext()
  const { tz } = useTimezone()

  const [logs, setLogs] = useState<CampaignEmailLog[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [loading, setLoading] = useState(false)
  const [search, setSearch] = useState("")
  const [statusFilter, setStatusFilter] = useState<string[]>([])
  const [selectedLog, setSelectedLog] = useState<CampaignLogDetail | null>(null)
  const [loadingDetail, setLoadingDetail] = useState(false)

  const fetchingRef = useRef(false)
  const pendingForceRef = useRef(false)
  const lastKeyRef = useRef("")
  const pageRef = useRef(page)
  const searchRef = useRef("")
  const statusFilterRef = useRef<string[]>([])
  const searchDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [debouncedSearch, setDebouncedSearch] = useState("")

  pageRef.current = page
  searchRef.current = debouncedSearch
  statusFilterRef.current = statusFilter

  useEffect(() => {
    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current)
    searchDebounceRef.current = setTimeout(() => {
      setDebouncedSearch(search)
      setPage(1)
    }, 300)
    return () => {
      if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current)
    }
  }, [search])

  const fetchLogs = useCallback(async (
    nextPage: number,
    nextSearch: string,
    nextStatuses: string[],
    options?: { force?: boolean }
  ) => {
    if (!activeTeamId || !supabaseId) return
    const key = `${campaignId}|${nextPage}|${nextSearch}|${statusKey(nextStatuses)}|${activeTeamId}`
    if (fetchingRef.current) {
      if (options?.force) pendingForceRef.current = true
      return
    }
    if (!options?.force && lastKeyRef.current === key) return
    fetchingRef.current = true
    const hasExistingRows = logs.length > 0
    if (!hasExistingRows) setLoading(true)
    try {
      const result = await service.getCampaignLogs(supabaseId, activeTeamId, campaignId, {
        page: nextPage,
        pageSize: 20,
        search: nextSearch || undefined,
        status: nextStatuses.length > 0 ? nextStatuses : undefined,
      })
      setLogs(result.logs)
      setTotal(result.total)
      setPage(result.page)
      setTotalPages(result.totalPages)
      lastKeyRef.current = key
    } catch (err) {
      console.error("[CampaignLogsTab] fetchLogs error", err)
      toast.error("Erro ao carregar logs da campanha")
    } finally {
      setLoading(false)
      fetchingRef.current = false
      if (pendingForceRef.current) {
        pendingForceRef.current = false
        void fetchLogs(pageRef.current, searchRef.current, statusFilterRef.current, { force: true })
      }
    }
  }, [activeTeamId, campaignId, logs.length, supabaseId])

  useEffect(() => {
    lastKeyRef.current = ""
    void fetchLogs(page, debouncedSearch, statusFilter)
  }, [fetchLogs, page, debouncedSearch, statusFilter])

  useEffect(() => {
    if (!dispatchProgressKey) return
    void fetchLogs(pageRef.current, searchRef.current, statusFilterRef.current, { force: true })
  }, [dispatchProgressKey, fetchLogs])

  const handleStatusFilterChange = useCallback((values: string[]) => {
    setStatusFilter(values)
    setPage(1)
    lastKeyRef.current = ""
  }, [])

  const serializeStatuses = useCallback(
    (statuses: string[]) => JSON.stringify([...statuses].sort()),
    []
  )

  const { query: logFilterQuery, handleQueryChange: handleLogFilterQueryChange } =
    useSyncedFilterQuery({
      state: statusFilter,
      toQuery: campaignLogsStateToFilterQuery,
      fromQuery: (nextQuery: FilterQuery) => filterQueryToCampaignLogsStatuses(nextQuery),
      serializeState: serializeStatuses,
      onStateChange: handleStatusFilterChange,
    })

  const activeLogPathKeys = useMemo(
    () => extractActivePathKeys(logFilterQuery),
    [logFilterQuery]
  )

  const logStatusOptions = useMemo(
    () => buildSemanticBadgeOptions(STATUS_FILTER_OPTIONS),
    []
  )

  const logFilterFields = useMemo<FilterField[]>(
    () => [
      {
        id: "status",
        label: "Status",
        type: "multiselect",
        icon: <Tag className="size-3.5" />,
        options: logStatusOptions,
        operators: MULTI_ANY_OF_OPERATOR,
        defaultOperator: "is_any_of",
        renderValue: renderSemanticSelectionValue as FilterField["renderValue"],
        disabled: activeLogPathKeys.has("status"),
        data: { allowDuplicate: false },
      },
    ],
    [activeLogPathKeys, logStatusOptions]
  )

  async function handleOpenDetail(logId: string) {
    if (!activeTeamId || !supabaseId || loadingDetail) return
    setLoadingDetail(true)
    try {
      const detail = await service.getCampaignLogDetail(supabaseId, activeTeamId, logId)
      setSelectedLog(detail)
    } catch (err) {
      console.error("[CampaignLogsTab] detail error", err)
      toast.error("Erro ao carregar detalhes do log")
    } finally {
      setLoadingDetail(false)
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <HeaderFiltersBar
        search={{
          value: search,
          onChange: setSearch,
          placeholder: "Buscar por nome ou e-mail...",
          className: "w-full sm:w-72",
        }}
        filters={{
          fields: logFilterFields,
          query: logFilterQuery,
          onQueryChange: handleLogFilterQueryChange,
        }}
        hasActiveFilters={Boolean(search || statusFilter.length > 0)}
        onClearAll={() => {
          setSearch("")
          handleStatusFilterChange([])
        }}
      />

      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Destinatário</TableHead>
              <TableHead>Assunto</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Grupo de contato</TableHead>
              <TableHead>Enviado em</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading && logs.length === 0 ? (
              Array.from({ length: 5 }).map((_, i) => (
                <TableRow key={i}>
                  {Array.from({ length: 6 }).map((__, j) => (
                    <TableCell key={j}>
                      <Skeleton className="h-4 w-full" />
                    </TableCell>
                  ))}
                </TableRow>
              ))
            ) : logs.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="py-8 text-center text-sm text-muted-foreground">
                  Nenhum log encontrado para esta campanha.
                </TableCell>
              </TableRow>
            ) : (
              logs.map((log) => {
                const statusCfg = resolveEmailLogStatusBadge(log.status)
                return (
                  <TableRow key={log.id}>
                    <TableCell>
                      <div className="font-mono text-sm">{log.recipientEmail}</div>
                      {log.recipientName ? (
                        <div className="text-xs text-muted-foreground">{log.recipientName}</div>
                      ) : null}
                    </TableCell>
                    <TableCell className="max-w-40 truncate text-sm">{log.subject}</TableCell>
                    <TableCell>
                      <Badge className={statusCfg.className}>{statusCfg.label}</Badge>
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {getAudienceLabel(log)}
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {log.sentAt
                        ? formatIntimezone(new Date(log.sentAt), "dd/MM/yyyy HH:mm", tz)
                        : "—"}
                    </TableCell>
                    <TableCell>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 px-2 text-xs"
                        disabled={loadingDetail}
                        onClick={() => void handleOpenDetail(log.id)}
                      >
                        Ver detalhes
                      </Button>
                    </TableCell>
                  </TableRow>
                )
              })
            )}
          </TableBody>
        </Table>
      </div>

      <div className="flex items-center justify-between text-sm text-muted-foreground">
        <span>{total.toLocaleString("pt-BR")} log(s)</span>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={page <= 1 || loading}
            onClick={() => {
              lastKeyRef.current = ""
              setPage((p) => Math.max(1, p - 1))
            }}
          >
            Anterior
          </Button>
          <span>
            {page} / {Math.max(1, totalPages)}
          </span>
          <Button
            variant="outline"
            size="sm"
            disabled={page >= totalPages || loading}
            onClick={() => {
              lastKeyRef.current = ""
              setPage((p) => p + 1)
            }}
          >
            Próxima
          </Button>
        </div>
      </div>

      <Dialog open={Boolean(selectedLog)} onOpenChange={(open) => { if (!open) setSelectedLog(null) }}>
        <DialogContent className="max-h-[90vh] flex flex-col max-w-md">
          <DialogHeader>
            <DialogTitle className="font-mono text-base">
              {selectedLog?.recipientEmail ?? "Detalhes do log"}
            </DialogTitle>
            {selectedLog?.recipientName ? (
              <DialogDescription>{selectedLog.recipientName}</DialogDescription>
            ) : null}
          </DialogHeader>
          {selectedLog ? (
            <div className="overflow-y-auto flex-1 flex flex-col gap-4">
              <div className="flex flex-col gap-1">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Assunto</p>
                <p className="text-sm">{selectedLog.subject}</p>
              </div>
              <div className="flex flex-col gap-1">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Grupo de contato</p>
                <p className="text-sm">{getAudienceLabel(selectedLog)}</p>
              </div>
              <div className="flex flex-col gap-1">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Status</p>
                <Badge className={resolveEmailLogStatusBadge(selectedLog.status).className}>
                  {resolveEmailLogStatusBadge(selectedLog.status).label}
                </Badge>
              </div>
              <Separator />
              <div className="flex flex-col gap-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Timestamps</p>
                {selectedLog.sentAt ? (
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Enviado em</span>
                    <span>{formatIntimezone(new Date(selectedLog.sentAt), "dd/MM/yyyy HH:mm", tz)}</span>
                  </div>
                ) : null}
                {selectedLog.deliveredAt ? (
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Entregue em</span>
                    <span>{formatIntimezone(new Date(selectedLog.deliveredAt), "dd/MM/yyyy HH:mm", tz)}</span>
                  </div>
                ) : null}
                {selectedLog.openedAt ? (
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Aberto em</span>
                    <span>{formatIntimezone(new Date(selectedLog.openedAt), "dd/MM/yyyy HH:mm", tz)}</span>
                  </div>
                ) : null}
                {selectedLog.clickedAt ? (
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Clicado em</span>
                    <span>{formatIntimezone(new Date(selectedLog.clickedAt), "dd/MM/yyyy HH:mm", tz)}</span>
                  </div>
                ) : null}
              </div>
              <Separator />
              <div className="flex flex-col gap-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Linha do Tempo</p>
                {selectedLog.events.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Nenhum evento registrado</p>
                ) : (
                  selectedLog.events.map((event) => {
                    const errorMessage =
                      typeof event.metadata?.errorMessage === "string"
                        ? event.metadata.errorMessage
                        : null
                    return (
                      <div key={event.id} className="flex flex-col gap-1 text-sm">
                        <div className="flex justify-between gap-2">
                          <span>{EVENT_LABELS[event.type] ?? event.type}</span>
                          <span className="text-muted-foreground">
                            {formatIntimezone(new Date(event.occurredAt), "dd/MM/yyyy HH:mm", tz)}
                          </span>
                        </div>
                        {errorMessage ? (
                          <p className="text-xs text-destructive">{errorMessage}</p>
                        ) : null}
                      </div>
                    )
                  })
                )}
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  )
}
