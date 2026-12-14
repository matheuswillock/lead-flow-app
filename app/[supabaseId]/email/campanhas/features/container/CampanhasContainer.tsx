"use client"

import { useState } from "react"
import dynamic from "next/dynamic"
import { BarChart3, Send, ShieldAlert, X } from "lucide-react"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { LeadsDateFilter } from "@/app/[supabaseId]/components/leads-filters/LeadsDateFilter"
import { LeadsFiltersLayout } from "@/app/[supabaseId]/components/leads-filters/LeadsFiltersLayout"
import { LeadsMultiFilter } from "@/app/[supabaseId]/components/leads-filters/LeadsMultiFilter"
import { useCampanhasContext } from "../context/CampanhasContext"
import type { DateRange } from "react-day-picker"
import { format } from "date-fns"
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

const STATUS_FILTER_OPTIONS = [
  { value: "draft", label: "Rascunhos" },
  { value: "scheduled", label: "Agendadas" },
  { value: "sending", label: "Enviando" },
  { value: "sent", label: "Enviadas" },
  { value: "partially_sent", label: "Parcialmente enviadas" },
  { value: "canceled", label: "Canceladas" },
  { value: "failed", label: "Falhou" },
  { value: "archived", label: "Arquivadas" },
]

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

  const dateRange: DateRange | undefined =
    dateFrom || dateTo
      ? {
          from: dateFrom ? new Date(`${dateFrom}T00:00:00`) : undefined,
          to: dateTo ? new Date(`${dateTo}T00:00:00`) : undefined,
        }
      : undefined

  function handleDateRangeChange(range: DateRange | undefined) {
    handleDateFilter(
      range?.from ? format(range.from, "yyyy-MM-dd") : "",
      range?.to ? format(range.to, "yyyy-MM-dd") : "",
    )
  }

  const hasActiveFilters = nameFilter || dateFrom || dateTo || statusFilter.length > 0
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

      <LeadsFiltersLayout>
        <Input
          className="h-8 w-64 text-sm"
          placeholder="Filtrar por nome..."
          value={nameFilter}
          onChange={(e) => handleNameFilter(e.target.value)}
        />
        <LeadsMultiFilter
          title="Status"
          options={STATUS_FILTER_OPTIONS}
          selectedValues={statusFilter}
          onChange={handleStatusFilter}
        />
        <LeadsDateFilter
          title="Data de criação"
          value={dateRange}
          onChange={handleDateRangeChange}
        />
        {hasActiveFilters ? (
          <Button variant="ghost" size="sm" className="h-8 gap-1 px-2 text-xs" onClick={clearFilters}>
            <X className="h-3 w-3" />
            Limpar filtros
          </Button>
        ) : null}
      </LeadsFiltersLayout>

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
