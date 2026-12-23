"use client"

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { AlertTriangle, ShieldAlert, Trash2 } from "lucide-react"
import { Button } from "@/components/reui/button"
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/reui/empty"
import { toast } from "@/components/smoothui/toast"
import type { DeletedLeadActions } from "@/components/deleted-leads/DeletedLeadActionsMenu"
import {
  DeletedLeadsFilters,
  type DeletedLeadFilterOptionList,
  type DeletedLeadFilterValues,
} from "@/components/deleted-leads/DeletedLeadsFilters"
import { DeletedLeadsMobileList } from "@/components/deleted-leads/DeletedLeadsMobileList"
import { DeletedLeadsPagination } from "@/components/deleted-leads/DeletedLeadsPagination"
import { DeletedLeadsPauseNotice } from "@/components/deleted-leads/DeletedLeadsPauseNotice"
import { DeletedLeadsTable } from "@/components/deleted-leads/DeletedLeadsTable"
import { DeletedLeadCardDialog } from "@/components/deleted-leads/DeletedLeadCardDialog"
import type { DeletedLeadAuditState } from "@/components/deleted-leads/DeletedLeadHistory"
import { DeletedLeadSidePanel } from "@/components/deleted-leads/DeletedLeadSidePanel"
import { useDeletedLeadCard } from "@/components/deleted-leads/useDeletedLeadCard"
import { PurgeDeletedLeadDialog } from "@/components/deleted-leads/PurgeDeletedLeadDialog"
import { RestoreDeletedLeadDialog } from "@/components/deleted-leads/RestoreDeletedLeadDialog"
import { AUDIT_SOURCE_LABELS, formatSaoPauloTime, sidePanelIsOpen } from "@/components/deleted-leads/deletedLeadRules"
import { DELETED_LEADS_TITLE_ID, focusLeadAfterOverlayClosed } from "@/components/deleted-leads/deletedLeadFocus"
import type { DeletedLeadItem, DeletedLeadPeopleOptions } from "@/components/deleted-leads/deletedLeadTypes"
import { getLeadStatusLabel, leadStatusLabels } from "@/lib/lead-status"
import { useDeletedLeadsContext } from "../context/DeletedLeadsContext"
import { createLatestRequestGate } from "@/components/deleted-leads/latestRequestGate"
import {
  DELETED_LEAD_EXPIRY_OPTIONS,
  DELETED_LEAD_PAGE_SIZE_OPTIONS,
  DELETED_LEAD_SOURCE_VALUES,
  countActiveDeletedLeadsFilters,
  type DeletedLeadsFilters as DeletedLeadsFilterState,
} from "@/components/deleted-leads/deletedLeadUrlFilters"

const NO_PEOPLE: DeletedLeadPeopleOptions = { deletedBy: [], sdr: [], closer: [] }
const STATUS_OPTIONS: DeletedLeadFilterOptionList = Object.entries(leadStatusLabels).map(([value, label]) => ({ value, label }))
const SOURCE_OPTIONS: DeletedLeadFilterOptionList = DELETED_LEAD_SOURCE_VALUES.map((value) => ({
  value,
  label: AUDIT_SOURCE_LABELS[value] ?? value,
}))
const EXPIRY_OPTIONS = DELETED_LEAD_EXPIRY_OPTIONS.map((value) => ({
  value,
  label: value === 0 ? "Expira hoje" : `Em até ${value} dias`,
}))

const RESTORE_SUCCESS = "Lead restaurado."
const PURGE_SUCCESS = "Lead excluído definitivamente."
const RESCHEDULE_WARNING =
  "Este lead tinha reunião no Google Calendar. Refaça o agendamento: o evento foi cancelado na exclusão."

const EMPTY_AUDIT: DeletedLeadAuditState = { status: "loading", entries: [], error: null }

function messageOf(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback
}

export function DeletedLeadsContainer() {
  const context = useDeletedLeadsContext()
  const { data, isLoading, error, forbidden, pausedUntil, filters, setFilter, setFilters, setSort, clearFilters, retry, restoreLead, purgeLead, fetchAudit, fetchCard } = context
  const { cardState, openCard, closeCard } = useDeletedLeadCard(fetchCard)
  const auditGateRef = useRef(createLatestRequestGate())

  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [audit, setAudit] = useState<DeletedLeadAuditState>(EMPTY_AUDIT)
  const [restoreTarget, setRestoreTarget] = useState<DeletedLeadItem | null>(null)
  const [restoringId, setRestoringId] = useState<string | null>(null)
  const [purgeTarget, setPurgeTarget] = useState<DeletedLeadItem | null>(null)
  const [purgeBusy, setPurgeBusy] = useState(false)
  const [purgeError, setPurgeError] = useState<string | null>(null)
  /** Último lead aberto ou com diálogo: para ele o foco volta ao fechar (a linha pode já ter saído da lista). */
  const lastLeadIdRef = useRef<string | null>(null)

  const items = useMemo(() => data?.items ?? [], [data])
  const selectedItem = useMemo(() => items.find((item) => item.id === selectedId) ?? null, [items, selectedId])
  const pausedUntilLabel = pausedUntil ? formatSaoPauloTime(pausedUntil) : null
  const activeCount = countActiveDeletedLeadsFilters(filters)
  /**
   * O painel é montado só quando nenhum diálogo está aberto, e os diálogos só existem enquanto abertos.
   * Desmontar (e não apenas fechar com animação) faz a troca acontecer num único commit: o Radix do painel
   * e o do diálogo são cópias diferentes e, se coexistirem, o pointer-events do body fica preso em "none".
   */
  const sidePanelOpen = sidePanelIsOpen(selectedItem !== null, [restoreTarget !== null, purgeTarget !== null, cardState !== null])

  /** Um só caminho para carregar o histórico, na abertura e em "Tentar de novo". Resposta de lead antigo não entra. */
  const loadAudit = useCallback(
    (leadId: string) => {
      const token = auditGateRef.current.begin()
      setAudit(EMPTY_AUDIT)
      fetchAudit(leadId)
        .then((entries) => {
          if (auditGateRef.current.isLatest(token)) setAudit({ status: "ready", entries, error: null })
        })
        .catch((err: unknown) => {
          if (auditGateRef.current.isLatest(token)) {
            setAudit({ status: "error", entries: [], error: messageOf(err, "Não foi possível carregar o histórico.") })
          }
        })
    },
    [fetchAudit],
  )

  useEffect(() => {
    if (selectedId) loadAudit(selectedId)
    else auditGateRef.current.begin()
  }, [selectedId, loadAudit])

  const openLead = useCallback((item: DeletedLeadItem) => {
    lastLeadIdRef.current = item.id
    setSelectedId(item.id)
  }, [])

  /** Painel e diálogos são desmontados (não só fechados) ao trocar: ver a montagem condicional abaixo. */
  const returnFocusToLead = useCallback((event: Event) => {
    event.preventDefault()
    focusLeadAfterOverlayClosed(lastLeadIdRef.current)
  }, [])

  /** Os filtros são um subconjunto de `DeletedLeadsFilters`, com os mesmos nomes e tipos. */
  const changeFilters = useCallback(
    (patch: Partial<DeletedLeadFilterValues>) => setFilters(patch as Partial<DeletedLeadsFilterState>),
    [setFilters],
  )

  const confirmRestore = useCallback(async () => {
    const target = restoreTarget
    if (!target || restoringId) return
    setRestoringId(target.id)
    try {
      const outcome = await restoreLead(target.id)
      toast.success(RESTORE_SUCCESS)
      if (outcome.googleMeetingNeedsRescheduling) toast.warning(RESCHEDULE_WARNING)
      setRestoreTarget(null)
      setSelectedId(null)
    } catch (err) {
      toast.error(messageOf(err, "Não foi possível restaurar este lead."))
      setRestoreTarget(null)
    } finally {
      setRestoringId(null)
    }
  }, [restoreTarget, restoringId, restoreLead])

  const openPurge = useCallback(
    (item: DeletedLeadItem) => {
      lastLeadIdRef.current = item.id
      setPurgeError(null)
      setPurgeTarget(item)
    },
    [],
  )

  const confirmPurge = useCallback(
    async (confirmLeadCode: string) => {
      const target = purgeTarget
      if (!target || purgeBusy) return
      setPurgeBusy(true)
      setPurgeError(null)
      try {
        await purgeLead(target.id, confirmLeadCode)
        toast.success(PURGE_SUCCESS)
        setPurgeTarget(null)
        setSelectedId(null)
      } catch (err) {
        setPurgeError(messageOf(err, "Não foi possível excluir este lead definitivamente."))
      } finally {
        setPurgeBusy(false)
      }
    },
    [purgeTarget, purgeBusy, purgeLead],
  )

  const requestRestore = useCallback((item: DeletedLeadItem) => {
    lastLeadIdRef.current = item.id
    setRestoreTarget(item)
  }, [])

  const viewCard = useCallback(
    (item: DeletedLeadItem) => {
      lastLeadIdRef.current = item.id
      openCard(item)
    },
    [openCard],
  )

  const actions: DeletedLeadActions = {
    onViewCard: viewCard,
    onRestore: requestRestore,
    onPurge: openPurge,
    purgeBlocked: pausedUntilLabel !== null,
    purgeBlockedUntil: pausedUntilLabel,
    restoringId,
  }

  if (forbidden) {
    return (
      <PageShell>
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <ShieldAlert aria-hidden="true" />
            </EmptyMedia>
            <EmptyTitle>Acesso restrito</EmptyTitle>
            <EmptyDescription>Só o master ou o gerente do time pode ver os leads excluídos.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      </PageShell>
    )
  }

  const hasItems = items.length > 0
  const showNoFilterResults = data !== null && !isLoading && !hasItems && activeCount > 0
  const showEmpty = data !== null && !isLoading && !hasItems && activeCount === 0
  /** Erro sem nenhum dado: só o estado de erro aparece; a lista não renderiza esqueleto por baixo. */
  const showErrorOnly = error !== null && data === null

  return (
    <PageShell>
      <DeletedLeadsPauseNotice untilLabel={pausedUntilLabel} />

      <DeletedLeadsFilters
        values={filters}
        people={data?.options ?? NO_PEOPLE}
        statusOptions={STATUS_OPTIONS}
        stageColors
        sourceOptions={SOURCE_OPTIONS}
        expiryOptions={EXPIRY_OPTIONS}
        activeCount={activeCount}
        onChange={changeFilters}
        onClearAll={clearFilters}
      />

      {error && !data ? (
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <AlertTriangle aria-hidden="true" />
            </EmptyMedia>
            <EmptyTitle>Não foi possível carregar</EmptyTitle>
            <EmptyDescription role="alert">{error}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button type="button" variant="outline" onClick={retry}>
              Tentar de novo
            </Button>
          </EmptyContent>
        </Empty>
      ) : null}

      {error && data ? (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-border p-3 text-sm" role="alert">
          <span>{error}</span>
          <Button type="button" variant="outline" size="sm" className="max-lg:h-11" onClick={retry}>
            Tentar de novo
          </Button>
        </div>
      ) : null}

      {showEmpty ? (
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Trash2 aria-hidden="true" />
            </EmptyMedia>
            <EmptyTitle>Nenhum lead excluído nos últimos 30 dias</EmptyTitle>
            <EmptyDescription>Quando um lead for excluído, ele aparece aqui por 30 dias.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : null}

      {showNoFilterResults ? (
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyTitle>Nenhum lead com esses filtros</EmptyTitle>
            <EmptyDescription>Tire um ou mais filtros para ver outros leads excluídos.</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button type="button" variant="outline" onClick={clearFilters}>
              Limpar filtros
            </Button>
          </EmptyContent>
        </Empty>
      ) : null}

      {!showEmpty && !showNoFilterResults && !showErrorOnly ? (
        <>
          <DeletedLeadsTable
            items={items}
            sort={filters.sort}
            dir={filters.dir}
            onSortChange={setSort}
            onOpen={openLead}
            actions={actions}
            isLoading={isLoading || data === null}
          />
          <DeletedLeadsMobileList
            items={items}
            isLoading={isLoading || data === null}
            onOpen={openLead}
            actions={actions}
          />
        </>
      ) : null}

      {data !== null && hasItems ? (
        <DeletedLeadsPagination
          page={data.page}
          pageSize={data.pageSize}
          pageSizeOptions={DELETED_LEAD_PAGE_SIZE_OPTIONS}
          total={data.total}
          totalPages={data.totalPages}
          onPageChange={(page) => setFilter("page", page)}
          onPageSizeChange={(pageSize) => setFilter("pageSize", pageSize as (typeof DELETED_LEAD_PAGE_SIZE_OPTIONS)[number])}
        />
      ) : null}

      {sidePanelOpen && selectedItem ? (
        <DeletedLeadSidePanel
          item={selectedItem}
          open
          onOpenChange={(open) => {
            if (!open) setSelectedId(null)
          }}
          onCloseAutoFocus={returnFocusToLead}
          audit={audit}
          onRetryAudit={() => {
            if (selectedId) loadAudit(selectedId)
          }}
          actions={actions}
        />
      ) : null}

      {cardState ? (
        <DeletedLeadCardDialog
          state={cardState}
          onClose={closeCard}
          onRetry={() => openCard(cardState.item)}
          statusLabel={getLeadStatusLabel}
          onCloseAutoFocus={returnFocusToLead}
        />
      ) : null}

      {restoreTarget ? (
        <RestoreDeletedLeadDialog
          open
          onOpenChange={(open) => {
            if (!open) setRestoreTarget(null)
          }}
          leadName={restoreTarget.name}
          pending={restoringId !== null}
          onConfirm={() => void confirmRestore()}
          onCloseAutoFocus={returnFocusToLead}
        />
      ) : null}

      {purgeTarget ? (
        <PurgeDeletedLeadDialog
          open
          onOpenChange={(open) => {
            if (!open && !purgeBusy) setPurgeTarget(null)
          }}
          leadName={purgeTarget.name}
          leadCode={purgeTarget.leadCode}
          pending={purgeBusy}
          error={purgeError}
          pausedUntilLabel={pausedUntilLabel}
          onConfirm={(code) => void confirmPurge(code)}
          onCloseAutoFocus={returnFocusToLead}
        />
      ) : null}
    </PageShell>
  )
}

function PageShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col gap-6 p-4 md:p-6">
      <header className="flex flex-col gap-1">
        <h1 id={DELETED_LEADS_TITLE_ID} tabIndex={-1} className="text-2xl font-bold tracking-tight">
          Leads excluídos
        </h1>
        <p className="text-sm text-muted-foreground">
          Leads excluídos ficam aqui por 30 dias. Depois disso, são apagados definitivamente.
        </p>
      </header>
      {children}
    </div>
  )
}
