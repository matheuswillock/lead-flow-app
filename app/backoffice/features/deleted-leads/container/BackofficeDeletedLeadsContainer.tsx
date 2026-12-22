"use client"

import Link from "next/link"
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react"
import { AlertTriangle, ArrowLeft, RotateCcw, ShieldAlert, Trash2 } from "lucide-react"
import { Button } from "@/components/reui/button"
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/reui/empty"
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/reui/alert-dialog"
import { toast } from "@/components/smoothui/toast"
import { DeletedLeadsFilters, type DeletedLeadFilterOptionList, type DeletedLeadFilterValues } from "@/components/deleted-leads/DeletedLeadsFilters"
import { DeletedLeadsMobileList } from "@/components/deleted-leads/DeletedLeadsMobileList"
import { DeletedLeadsPagination } from "@/components/deleted-leads/DeletedLeadsPagination"
import { DeletedLeadsTable } from "@/components/deleted-leads/DeletedLeadsTable"
import { DeletedLeadSidePanel, type DeletedLeadAuditState } from "@/components/deleted-leads/DeletedLeadSidePanel"
import { RestoreDeletedLeadDialog } from "@/components/deleted-leads/RestoreDeletedLeadDialog"
import { AUDIT_SOURCE_LABELS } from "@/components/deleted-leads/deletedLeadRules"
import type { DeletedLeadItem, DeletedLeadPeopleOptions, RestoreLeadOutcome } from "@/components/deleted-leads/deletedLeadTypes"
import type { BatchRestoreSummary } from "@/components/deleted-leads/deletedLeadBatch"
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

function restoreCountLabel(count: number): string {
  return count === 1 ? "Restaurar 1 lead" : `Restaurar ${count} leads`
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
  } = context

  const auditGateRef = useRef(createLatestRequestGate())
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [audit, setAudit] = useState<DeletedLeadAuditState>(EMPTY_AUDIT)
  const [restoreTarget, setRestoreTarget] = useState<DeletedLeadItem | null>(null)
  const [teamTarget, setTeamTarget] = useState<DeletedLeadItem | null>(null)
  const [batchConfirmOpen, setBatchConfirmOpen] = useState(false)
  const [batchNames, setBatchNames] = useState<Record<string, string>>({})

  const items = data?.items ?? []
  const selectedItem = items.find((item) => item.id === selectedId) ?? null
  const activeCount = countActiveDeletedLeadsFilters(filters)
  const hasItems = items.length > 0
  const showNoFilterResults = data !== null && !isLoading && !hasItems && activeCount > 0
  const showEmpty = data !== null && !isLoading && !hasItems && activeCount === 0
  const showErrorOnly = error !== null && data === null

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

  const changeFilter = useCallback(
    <K extends keyof DeletedLeadFilterValues>(key: K, value: DeletedLeadFilterValues[K]) => {
      setFilter(key, value as DeletedLeadsFilterState[K])
    },
    [setFilter],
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
      const summary: BatchRestoreSummary | null = await restoreSelected(targets)
      if (!summary) return
      if (summary.outcome === "all_restored") toast.success(summary.title)
      else if (summary.outcome === "partial") toast.warning(summary.title)
      else toast.error(summary.title)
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
        sourceOptions={SOURCE_OPTIONS}
        expiryOptions={EXPIRY_OPTIONS}
        activeCount={activeCount}
        onChange={changeFilter}
        onClearAll={clearFilters}
      />

      {selectedItems.length > 0 ? (
        <div
          role="region"
          aria-label="Restauração em lote"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card p-3"
        >
          <span className="text-sm">
            {selectedItems.length === 1 ? "1 lead selecionado" : `${selectedItems.length} leads selecionados`}
          </span>
          <Button type="button" className="max-lg:h-11" disabled={batchBusy} aria-busy={batchBusy} onClick={() => setBatchConfirmOpen(true)}>
            <RotateCcw data-icon="inline-start" aria-hidden="true" />
            {restoreCountLabel(selectedItems.length)}
          </Button>
        </div>
      ) : null}

      {batchSummary ? (
        <div
          role={batchSummary.outcome === "all_restored" ? "status" : "alert"}
          className="flex flex-col gap-2 rounded-lg border border-border p-3 text-sm"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-medium">{batchSummary.title}</span>
            <Button type="button" variant="ghost" size="sm" className="max-lg:h-11" onClick={clearBatchSummary}>
              Fechar aviso
            </Button>
          </div>
          {batchSummary.failures.length > 0 ? (
            <ul className="flex flex-col gap-1">
              {batchSummary.failures.map((failure) => (
                <li key={failure.leadId}>
                  <span className="font-medium">{batchNames[failure.leadId] ?? "Lead"}:</span> {failure.message}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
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
            onOpen={(item) => setSelectedId(item.id)}
            onRestore={setRestoreTarget}
            restoringId={restoringId}
            purgeBlocked={false}
            purgeBlockedUntil={null}
            isLoading={isLoading || data === null}
            statusLabel={config.statusLabel}
            selection={{ selectedIds, onToggle: toggleLead, onToggleAll: toggleAllOnPage }}
            showTeamColumn={showTeamColumn}
            onRestoreTeam={showTeamColumn ? setTeamTarget : undefined}
            restoringTeamId={restoringTeamId}
          />
          <DeletedLeadsMobileList
            items={items}
            isLoading={isLoading || data === null}
            onOpen={(item) => setSelectedId(item.id)}
            onRestore={setRestoreTarget}
            restoringId={restoringId}
            selection={{ selectedIds, onToggle: toggleLead, onToggleAll: toggleAllOnPage }}
            showTeamColumn={showTeamColumn}
            onRestoreTeam={showTeamColumn ? setTeamTarget : undefined}
            restoringTeamId={restoringTeamId}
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

      <DeletedLeadSidePanel
        item={selectedItem}
        open={selectedItem !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedId(null)
        }}
        audit={audit}
        onRetryAudit={() => {
          if (selectedId) loadAudit(selectedId)
        }}
        restoring={restoringId !== null && restoringId === selectedId}
        purgeBlocked={false}
        purgeBlockedUntil={null}
        onRestore={setRestoreTarget}
        statusLabel={config.statusLabel}
      />

      {restoreTarget ? (
        <RestoreDeletedLeadDialog
          open
          onOpenChange={(open) => {
            if (!open) setRestoreTarget(null)
          }}
          leadName={restoreTarget.name}
          pending={restoringId !== null}
          onConfirm={() => void confirmRestore()}
        />
      ) : null}

      <AlertDialog
        open={teamTarget !== null}
        onOpenChange={(open) => {
          if (!open && restoringTeamId === null) setTeamTarget(null)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Restaurar {teamTarget?.teamName ?? "este time"}?</AlertDialogTitle>
            <AlertDialogDescription>
              O time volta a funcionar. Os leads continuam na lixeira até serem restaurados. A cobrança do cliente é
              recalculada.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={restoringTeamId !== null}>Cancelar</AlertDialogCancel>
            <Button type="button" disabled={restoringTeamId !== null} aria-busy={restoringTeamId !== null} onClick={() => void confirmTeamRestore()}>
              <RotateCcw data-icon="inline-start" aria-hidden="true" />
              Restaurar time
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={batchConfirmOpen} onOpenChange={setBatchConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{restoreCountLabel(selectedItems.length)}?</AlertDialogTitle>
            <AlertDialogDescription>
              {config.batchDescription}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <Button type="button" disabled={batchBusy} aria-busy={batchBusy} onClick={() => void confirmBatch()}>
              <RotateCcw data-icon="inline-start" aria-hidden="true" />
              {restoreCountLabel(selectedItems.length)}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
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
        <h1 className="text-2xl font-bold tracking-tight">Leads excluídos</h1>
        <p className="text-sm text-muted-foreground">
          Leads excluídos ficam aqui por 30 dias. Depois disso, são apagados definitivamente.
        </p>
      </header>
      {children}
    </div>
  )
}
