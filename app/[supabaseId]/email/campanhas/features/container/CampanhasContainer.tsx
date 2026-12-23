"use client"

import { useCallback, useMemo, useState } from "react"
import dynamic from "next/dynamic"
import { BarChart3, Calendar, Send, ShieldAlert, Tag } from "lucide-react"
import { Alert, AlertDescription, AlertTitle } from "@/components/reui/alert"
import { Button } from "@/components/reui/button"
import { HeaderFiltersBar } from "@/app/[supabaseId]/components/header-filters/HeaderFiltersBar"
import {
  DATE_BETWEEN_OPERATOR,
  MULTI_ANY_OF_OPERATOR,
} from "@/app/[supabaseId]/components/header-filters/filterPtBrLocale"
import {
  buildSemanticBadgeOptions,
  dateRangeValueText,
  renderDateRangeValue,
  renderSemanticSelectionValue,
} from "@/app/[supabaseId]/components/header-filters/filterOptionRenderers"
import { useSyncedFilterQuery } from "@/app/[supabaseId]/components/header-filters/useSyncedFilterQuery"
import { extractActivePathKeys } from "@/app/[supabaseId]/components/header-filters/adapters/adapterHelpers"
import {
  campanhasStateToFilterQuery,
  filterQueryToCampanhasState,
  type CampanhasFiltersState,
} from "@/app/[supabaseId]/components/header-filters/adapters/campanhasFilterAdapter"
import type { FilterField, FilterQuery } from "@/components/reui/filters/filters-types"
import { useCampanhasContext } from "../context/CampanhasContext"
import { CampaignList } from "../components/CampaignList"
import { CampaignWizardDialog } from "../components/CampaignWizardDialog"
import type { ComponentType } from "react"
import { CampaignDetailSheet } from "../components/CampaignDetailSheet"
import { CampaignsOverviewPanel } from "../components/analytics/CampaignsOverviewPanel"
import { useStudioEmailRuntime } from "@/lib/email/use-studio-email-runtime"
import { ReadOnlyActionGuard } from "@/app/[supabaseId]/components/ReadOnlyActionGuard"

type AnalyticsDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  campaignId?: string
  campaignName?: string
  campaignErrorMessage?: string | null
  defaultTab?: "metrics" | "logs"
  activeDispatch?: import("../context/CampanhasTypes").CampaignDispatchProgress | null
  latestDispatch?: import("../context/CampanhasTypes").CampaignDispatchProgress | null
  dispatchProgressSummary?: import("../context/CampanhasTypes").CampaignDispatchProgressSummary | null
  isParentCampaign?: boolean
}

const DefaultCampaignAnalyticsDialog = dynamic(
  () =>
    import("../components/analytics/CampaignAnalyticsDialog").then(
      (mod) => mod.CampaignAnalyticsDialog
    ),
  { ssr: false }
) as ComponentType<AnalyticsDialogProps>

const STATUS_FILTER_ITEMS = [
  { value: "draft", label: "Rascunhos", tone: "neutral" as const },
  { value: "scheduled", label: "Agendadas", tone: "info" as const },
  { value: "sending", label: "Enviando", tone: "warning" as const },
  { value: "sent", label: "Enviadas", tone: "success" as const },
  { value: "partially_sent", label: "Parcialmente enviadas", tone: "warning" as const },
  { value: "canceled", label: "Canceladas", tone: "neutral" as const },
  { value: "failed", label: "Falhou", tone: "danger" as const },
  { value: "archived", label: "Arquivadas", tone: "neutral" as const },
]

const serializeCampanhasFilters = (state: CampanhasFiltersState) =>
  JSON.stringify({
    statusFilter: [...state.statusFilter].sort(),
    dateFrom: state.dateFrom,
    dateTo: state.dateTo,
  })

export function CampanhasContainer({
  AnalyticsDialogComponent = DefaultCampaignAnalyticsDialog,
}: {
  AnalyticsDialogComponent?: ComponentType<AnalyticsDialogProps>
}) {
  const { readOnly } = useStudioEmailRuntime()
  const {
    statusFilter,
    nameFilter,
    dateFrom,
    dateTo,
    handleStatusFilter,
    handleNameFilter,
    handleDateFilter,
    clearFilters,
    openWizard,
    campaigns,
    detailCampaign,
    credits,
    releasingSendingHealth,
    releaseSendingHealth,
  } = useCampanhasContext()
  const sendingHealthBlocked = Boolean(credits?.sendingHealthBlocked)
  const canReleaseSendingHealth = Boolean(credits?.canReleaseSendingHealth)
  const [analyticsOpen, setAnalyticsOpen] = useState(false)
  const [analyticsDefaultTab, setAnalyticsDefaultTab] = useState<"metrics" | "logs">("metrics")

  const campanhasFilterState = useMemo<CampanhasFiltersState>(
    () => ({ statusFilter, dateFrom, dateTo }),
    [dateFrom, dateTo, statusFilter]
  )

  const handleCampanhasStateChange = useCallback(
    (next: CampanhasFiltersState) => {
      if (JSON.stringify(next.statusFilter) !== JSON.stringify(statusFilter)) {
        handleStatusFilter(next.statusFilter)
      }
      if (next.dateFrom !== dateFrom || next.dateTo !== dateTo) {
        handleDateFilter(next.dateFrom, next.dateTo)
      }
    },
    [dateFrom, dateTo, handleDateFilter, handleStatusFilter, statusFilter]
  )

  const { query: filterQuery, handleQueryChange } = useSyncedFilterQuery({
    state: campanhasFilterState,
    toQuery: campanhasStateToFilterQuery,
    fromQuery: (nextQuery: FilterQuery) => filterQueryToCampanhasState(nextQuery),
    serializeState: serializeCampanhasFilters,
    onStateChange: handleCampanhasStateChange,
  })

  const activePathKeys = useMemo(
    () => extractActivePathKeys(filterQuery),
    [filterQuery]
  )

  const statusOptions = useMemo(
    () => buildSemanticBadgeOptions(STATUS_FILTER_ITEMS),
    []
  )

  const filterFields = useMemo<FilterField[]>(
    () => [
      {
        id: "status",
        label: "Status",
        type: "multiselect",
        icon: <Tag className="size-3.5" />,
        options: statusOptions,
        operators: MULTI_ANY_OF_OPERATOR,
        defaultOperator: "is_any_of",
        renderValue: renderSemanticSelectionValue as FilterField["renderValue"],
        disabled: activePathKeys.has("status"),
        data: { allowDuplicate: false },
      },
      {
        id: "createdAt",
        label: "Data de criação",
        icon: <Calendar className="size-3.5" />,
        operators: DATE_BETWEEN_OPERATOR,
        defaultOperator: "between",
        editor: "date-range",
        renderValue: renderDateRangeValue as FilterField["renderValue"],
        valueText: dateRangeValueText as FilterField["valueText"],
        disabled: activePathKeys.has("createdAt"),
        data: { allowFutureDates: false, allowDuplicate: false },
      },
    ],
    [activePathKeys, statusOptions]
  )

  const hasActiveFilters = Boolean(nameFilter || dateFrom || dateTo || statusFilter.length > 0)
  const [analyticsCampaign, setAnalyticsCampaign] = useState<{
    id: string
    name: string
    errorMessage?: string | null
  } | null>(null)

  function openGeneralAnalytics() {
    setAnalyticsCampaign(null)
    setAnalyticsOpen(true)
  }

  function openCampaignAnalytics(campaign: {
    id: string
    name: string
    errorMessage?: string | null
    defaultTab?: "metrics" | "logs"
  }, defaultTab?: "metrics" | "logs") {
    setAnalyticsCampaign(campaign)
    setAnalyticsDefaultTab(campaign.defaultTab ?? defaultTab ?? "metrics")
    setAnalyticsOpen(true)
  }

  const liveAnalyticsCampaign =
    analyticsCampaign == null
      ? null
      : detailCampaign?.id === analyticsCampaign.id
        ? detailCampaign
        : campaigns.find((campaign) => campaign.id === analyticsCampaign.id) ?? null

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Send className="h-6 w-6" />
          <h1 className="text-2xl font-semibold">Campanhas</h1>
        </div>
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            className="max-lg:h-11"
            onClick={openGeneralAnalytics}
          >
            <BarChart3 data-icon="inline-start" />
            Métricas
          </Button>
          <ReadOnlyActionGuard>
            <Button
              size="sm"
              className="max-lg:h-11"
              onClick={() => void openWizard()}
              disabled={readOnly || sendingHealthBlocked}
              title={
                sendingHealthBlocked
                  ? (credits?.sendingHealthBlockReason ??
                    "O envio de campanhas deste time está pausado pela trava de reputação.")
                  : undefined
              }
            >
              + Nova Campanha
            </Button>
          </ReadOnlyActionGuard>
        </div>
      </div>

      {/*
        A copy do bloqueio (`formatSendingHealthBlockMessage`) manda o owner
        "liberar o envio". Sem esta ação o usuário era mandado para um lugar
        onde nada existia. O botão só aparece quando o servidor confirma que a
        liberação é possível para QUEM está olhando (`canReleaseSendingHealth`
        = master + `paused`); `suspended` continua exclusivo do backoffice.
      */}
      {sendingHealthBlocked ? (
        <Alert variant="destructive" data-testid="sending-health-block-alert">
          <ShieldAlert />
          <AlertTitle>Envio de campanhas bloqueado</AlertTitle>
          <AlertDescription>
            <p>
              {credits?.sendingHealthBlockReason ??
                "O envio de campanhas deste time está pausado pela trava de reputação."}
            </p>
            {canReleaseSendingHealth ? (
              <ReadOnlyActionGuard>
                <Button
                  size="sm"
                  variant="outline"
                  className="max-lg:h-11"
                  disabled={releasingSendingHealth}
                  onClick={() => void releaseSendingHealth()}
                  data-testid="release-sending-health-button"
                >
                  {releasingSendingHealth ? "Liberando..." : "Liberar envio"}
                </Button>
              </ReadOnlyActionGuard>
            ) : null}
          </AlertDescription>
        </Alert>
      ) : null}

      <CampaignsOverviewPanel />

      <HeaderFiltersBar
        search={{
          value: nameFilter,
          onChange: handleNameFilter,
          placeholder: "Filtrar por nome...",
          className: "w-full sm:w-64",
        }}
        filters={{
          fields: filterFields,
          query: filterQuery,
          onQueryChange: handleQueryChange,
        }}
        hasActiveFilters={hasActiveFilters}
        onClearAll={clearFilters}
        clearLabel="Limpar filtros"
      />

      <CampaignList onOpenAnalytics={openCampaignAnalytics} />
      <CampaignWizardDialog />
      <CampaignDetailSheet onOpenAnalytics={openCampaignAnalytics} />
      <AnalyticsDialogComponent
        open={analyticsOpen}
        onOpenChange={setAnalyticsOpen}
        campaignId={analyticsCampaign?.id}
        campaignName={analyticsCampaign?.name}
        campaignErrorMessage={analyticsCampaign?.errorMessage}
        defaultTab={analyticsDefaultTab}
        activeDispatch={liveAnalyticsCampaign?.activeDispatch}
        latestDispatch={liveAnalyticsCampaign?.latestDispatch}
        dispatchProgressSummary={liveAnalyticsCampaign?.dispatchProgressSummary}
        isParentCampaign={liveAnalyticsCampaign?.isParentCampaign}
      />
    </div>
  )
}
