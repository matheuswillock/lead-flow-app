"use client"

import Link from "next/link"
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react"
import { AlertTriangle, ArrowLeft, ShieldAlert, Trash2 } from "lucide-react"
import { Button } from "@/components/reui/button"
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/reui/empty"
import { toast } from "@/components/smoothui/toast"
import type { DeletedLeadActions } from "@/components/deleted-leads/DeletedLeadActionsMenu"
import { BatchRestoreDeletedLeadsDialog } from "@/components/deleted-leads/BatchRestoreDeletedLeadsDialog"
import { BatchSelectionBar, BatchSummaryNotice, restoreCountLabel } from "@/components/deleted-leads/DeletedLeadBatchNotices"
import { DeletedLeadsFilters, type DeletedLeadFilterOptionList, type DeletedLeadFilterValues } from "@/components/deleted-leads/DeletedLeadsFilters"
import { DeletedLeadsMobileList } from "@/components/deleted-leads/DeletedLeadsMobileList"
import { DeletedLeadsPagination } from "@/components/deleted-leads/DeletedLeadsPagination"
import { DeletedLeadsTable } from "@/components/deleted-leads/DeletedLeadsTable"
import { DeletedLeadCardDialog } from "@/components/deleted-leads/DeletedLeadCardDialog"
import type { DeletedLeadAuditState } from "@/components/deleted-leads/DeletedLeadHistory"
import { DeletedLeadSidePanel } from "@/components/deleted-leads/DeletedLeadSidePanel"
import { useDeletedLeadCard } from "@/components/deleted-leads/useDeletedLeadCard"
import { RestoreDeletedLeadDialog } from "@/components/deleted-leads/RestoreDeletedLeadDialog"
import { RestoreDeletedTeamDialog } from "@/components/deleted-leads/RestoreDeletedTeamDialog"
import { AUDIT_SOURCE_LABELS, sidePanelIsOpen } from "@/components/deleted-leads/deletedLeadRules"
import {
  DELETED_LEADS_BATCH_TRIGGER_SELECTOR,
  DELETED_LEADS_TITLE_ID,
  focusAfterOverlayClosed,
  focusLeadAfterOverlayClosed,
} from "@/components/deleted-leads/deletedLeadFocus"
import type { DeletedLeadItem, DeletedLeadPeopleOptions, RestoreLeadOutcome } from "@/components/deleted-leads/deletedLeadTypes"
import {
  DELETED_LEAD_EXPIRY_OPTIONS,
  DELETED_LEAD_PAGE_SIZE_OPTIONS,
  DELETED_LEAD_SOURCE_VALUES,
  countActiveDeletedLeadsFilters,
  type DeletedLeadsFilters as DeletedLeadsFilterState,
} from "@/components/deleted-leads/deletedLeadUrlFilters"
import { createLatestRequestGate } from "@/components/deleted-leads/latestRequestGate"
import { useBackofficeDeletedLeadsContext } from "../context/BackofficeDeletedLeadsContext"

const NO_PEOPLE: DeletedLeadPeopleOptions = { deletedBy: [], sdr: [], closer: [] }
const SOURCE_OPTIONS: DeletedLeadFilterOptionList = DELETED_LEAD_SOURCE_VALUES.map((value) => ({
  value,
  label: AUDIT_SOURCE_LABELS[value] ?? value,
}))
const EXPIRY_OPTIONS = DELETED_LEAD_EXPIRY_OPTIONS.map((value) => ({
  value,
  label: value === 0 ? "Expira hoje" : `Em até ${value} dias`,
}))
const EMPTY_AUDIT: DeletedLeadAuditState = { status: "loading", entries: [], error: null }
const RESCHEDULE_WARNING =
  "Este lead tinha reunião no Google Calendar. Refaça o agendamento: o evento foi cancelado na exclusão."

function messageOf(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback
}

export type BackofficeDeletedLeadsContainerProps = {
  /** Rótulo e opções do filtro de status: a página passa os da sua população de leads. */
  statusLabel: (status: string) => string
  statusOptions: DeletedLeadFilterOptionList
  /** Frase do diálogo de restauração em lote, com o destino certo da página. */
  batchDescription: string
  /** Coluna "Time" e restauração de time excluído: só na página do cliente. */
  showTeamColumn: boolean
  backHref: string
  backLabel: string
}

export function BackofficeDeletedLeadsContainer({
  statusLabel,
  statusOptions,
  batchDescription,
  showTeamColumn,
  backHref,
  backLabel,
}: BackofficeDeletedLeadsContainerProps) {
  const config = { statusLabel, statusOptions, batchDescription }
  const context = useBackofficeDeletedLeadsContext()
  const {
    data,
    isLoading,
    error,
    forbidden,
    filters,
    setFilter,
    setFilters,
    setSort,
    clearFilters,
    retry,
    selectedIds,
    selectedItems,
    toggleLead,
    toggleAllOnPage,
    restoreOne,
    restoreSelected,
    restoreTeam,
    restoringId,
    restoringTeamId,
    batchBusy,
    batchSummary,
    clearBatchSummary,
    fetchAudit,
    fetchCard,
  } = context
  const { cardState, openCard, closeCard } = useDeletedLeadCard(fetchCard)

  const auditGateRef = useRef(createLatestRequestGate())
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [audit, setAudit] = useState<DeletedLeadAuditState>(EMPTY_AUDIT)
  const [restoreTarget, setRestoreTarget] = useState<DeletedLeadItem | null>(null)
  const [teamTarget, setTeamTarget] = useState<DeletedLeadItem | null>(null)
  const [batchConfirmOpen, setBatchConfirmOpen] = useState(false)
  const [batchNames, setBatchNames] = useState<Record<string, string>>({})
  /** Último lead aberto ou com diálogo: para ele o foco volta ao fechar (a linha pode já ter saído da lista). */
  const lastLeadIdRef = useRef<string | null>(null)

  const items = data?.items ?? []
  const selectedItem = items.find((item) => item.id === selectedId) ?? null
  const activeCount = countActiveDeletedLeadsFilters(filters)
  const hasItems = items.length > 0
  const showNoFilterResults = data !== null && !isLoading && !hasItems && activeCount > 0
  const showEmpty = data !== null && !isLoading && !hasItems && activeCount === 0
  const showErrorOnly = error !== null && data === null
  /** Painel e diálogos são montados só quando é a vez deles (ver a montagem condicional no JSX). */
  const sidePanelOpen = sidePanelIsOpen(selectedItem !== null, [restoreTarget !== null, teamTarget !== null, batchConfirmOpen, cardState !== null])
  const listLoading = isLoading || data === null
  const selection = { selectedIds, onToggle: toggleLead, onToggleAll: toggleAllOnPage }

  const openLead = useCallback((item: DeletedLeadItem) => {
    lastLeadIdRef.current = item.id
    setSelectedId(item.id)
  }, [])

  const requestRestore = useCallback((item: DeletedLeadItem) => {
    lastLeadIdRef.current = item.id
    setRestoreTarget(item)
  }, [])

  const requestTeamRestore = useCallback((item: DeletedLeadItem) => {
    lastLeadIdRef.current = item.id
    setTeamTarget(item)
  }, [])

  /** Ao sair, o foco volta ao lead (se outro painel ou diálogo já abriu, ele cuida do foco). */
  const returnFocusToLead = useCallback((event: Event) => {
    event.preventDefault()
    focusLeadAfterOverlayClosed(lastLeadIdRef.current)
  }, [])

  /** Diálogo de lote: o foco volta ao botão "Restaurar N leads"; sem ele, ao título. */
  const returnFocusToBatch = useCallback((event: Event) => {
    event.preventDefault()
    focusAfterOverlayClosed(DELETED_LEADS_BATCH_TRIGGER_SELECTOR)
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
    onRestoreTeam: showTeamColumn ? requestTeamRestore : undefined,
    purgeBlocked: false,
    purgeBlockedUntil: null,
    restoringId,
    restoringTeamId,
  }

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

  const changeFilters = useCallback(
    (patch: Partial<DeletedLeadFilterValues>) => setFilters(patch as Partial<DeletedLeadsFilterState>),
    [setFilters],
  )

  const confirmRestore = useCallback(async () => {
    const target = restoreTarget
    if (!target) return
    try {
      const outcome: RestoreLeadOutcome = await restoreOne(target)
      toast.success("Lead restaurado.")
      if (outcome.googleMeetingNeedsRescheduling) toast.warning(RESCHEDULE_WARNING)
      setSelectedId(null)
    } catch (err) {
      toast.error(messageOf(err, "Não foi possível restaurar este lead."))
    } finally {
      setRestoreTarget(null)
    }
  }, [restoreTarget, restoreOne])

  const confirmTeamRestore = useCallback(async () => {
    const target = teamTarget
    if (!target) return
    try {
      await restoreTeam(target)
      toast.success("Time restaurado.")
    } catch (err) {
      toast.error(messageOf(err, "Não foi possível restaurar este time."))
    } finally {
      setTeamTarget(null)
    }
  }, [teamTarget, restoreTeam])

  /** Lote: o resumo diz quantos voltaram e lista os que não voltaram, com o motivo. */
  const confirmBatch = useCallback(async () => {
    setBatchConfirmOpen(false)
    const targets = selectedItems
    setBatchNames(Object.fromEntries(targets.map((item) => [item.id, item.name])))
    try {
      // O resumo aparece no aviso fixo da página (BatchSummaryNotice), não num toast.
      await restoreSelected(targets)
    } catch (err) {
      toast.error(messageOf(err, "Não foi possível restaurar os leads selecionados."))
    }
  }, [selectedItems, restoreSelected])

  if (forbidden) {
    return (
      <PageShell backHref={backHref} backLabel={backLabel}>
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <ShieldAlert aria-hidden="true" />
            </EmptyMedia>
            <EmptyTitle>Acesso restrito</EmptyTitle>
            <EmptyDescription>Só o gerente pode ver os leads excluídos.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      </PageShell>
    )
  }

  return (
    <PageShell backHref={backHref} backLabel={backLabel}>
      <DeletedLeadsFilters
        values={filters}
        people={data?.options ?? NO_PEOPLE}
        statusOptions={config.statusOptions}
        stageColors={showTeamColumn}
        sourceOptions={SOURCE_OPTIONS}
        expiryOptions={EXPIRY_OPTIONS}
        activeCount={activeCount}
        onChange={changeFilters}
        onClearAll={clearFilters}
      />

      {selectedItems.length > 0 ? (
        <BatchSelectionBar count={selectedItems.length} busy={batchBusy} onRestore={() => setBatchConfirmOpen(true)} />
      ) : null}

      {batchSummary ? (
        <BatchSummaryNotice summary={batchSummary} namesById={batchNames} onClose={clearBatchSummary} />
      ) : null}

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
            isLoading={listLoading}
            statusLabel={config.statusLabel}
            selection={selection}
            showTeamColumn={showTeamColumn}
          />
          <DeletedLeadsMobileList
            items={items}
            isLoading={listLoading}
            onOpen={openLead}
            actions={actions}
            selection={selection}
            showTeamColumn={showTeamColumn}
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
          statusLabel={config.statusLabel}
        />
      ) : null}

      {cardState ? (
        <DeletedLeadCardDialog
          state={cardState}
          onClose={closeCard}
          onRetry={() => openCard(cardState.item)}
          statusLabel={config.statusLabel}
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

      {teamTarget !== null ? (
        <RestoreDeletedTeamDialog
          teamName={teamTarget.teamName}
          pending={restoringTeamId !== null}
          onOpenChange={(open) => {
            if (!open && restoringTeamId === null) setTeamTarget(null)
          }}
          onConfirm={() => void confirmTeamRestore()}
          onCloseAutoFocus={returnFocusToLead}
        />
      ) : null}

      {batchConfirmOpen ? (
        <BatchRestoreDeletedLeadsDialog
          label={restoreCountLabel(selectedItems.length)}
          description={config.batchDescription}
          busy={batchBusy}
          onOpenChange={setBatchConfirmOpen}
          onConfirm={() => void confirmBatch()}
          onCloseAutoFocus={returnFocusToBatch}
        />
      ) : null}
    </PageShell>
  )
}

function PageShell({ children, backHref, backLabel }: { children: ReactNode; backHref: string; backLabel: string }) {
  return (
    <div className="flex flex-col gap-6 p-4 md:p-6">
      <header className="flex flex-col gap-2">
        <Link
          href={backHref}
          className="inline-flex w-fit items-center gap-1 rounded-sm text-sm text-muted-foreground hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none max-lg:min-h-11"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          {backLabel}
        </Link>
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
