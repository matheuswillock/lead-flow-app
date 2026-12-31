"use client"

import { useParams, useRouter, useSearchParams } from "next/navigation"
import { Radio } from "lucide-react"
import { Button } from "@/components/reui/button"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/reui/empty"
import { Skeleton } from "@/components/reui/skeleton"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/reui/tabs"
import { DialerLiveTab } from "../components/DialerLiveTab"
import { DialerOverviewTab } from "../components/DialerOverviewTab"
import { DialerRadarTab } from "../components/DialerRadarTab"
import { useDialerAoVivoContext } from "../context/DialerAoVivoContext"

const TABS = [
  { value: "visao-geral", label: "Visão geral" },
  { value: "ao-vivo", label: "Ao vivo" },
  { value: "radar", label: "Radar" },
] as const

export function DialerAoVivoContainer() {
  const params = useParams<{ supabaseId: string }>()
  const router = useRouter()
  const searchParams = useSearchParams()
  const {
    isLoading,
    isRefreshing,
    isSavingRules,
    errorMessage,
    periodPreset,
    overview,
    live,
    radar,
    setPeriodPreset,
    refreshAll,
    refreshLive,
    saveRadarRules,
  } = useDialerAoVivoContext()

  const requestedTab = searchParams.get("tab")
  const activeTab =
    TABS.some((t) => t.value === requestedTab) && requestedTab
      ? requestedTab
      : "visao-geral"

  const basePath = `/${params.supabaseId}/discador/ao-vivo`

  return (
    <div className="flex-1 min-w-0 flex flex-col">
      <div className="bg-grid">
        <div className="px-6 py-6 max-w-370 mx-auto w-full flex flex-col gap-6">
          <div className="flex flex-col gap-1">
            <h1 className="font-display text-2xl font-bold leading-none tracking-tight">
              Monitoramento ao vivo
            </h1>
            <p className="text-xs text-muted-foreground mt-1">
              Acompanhe a visão geral do dia, operadores conectados e alertas do Radar da discadora.
            </p>
          </div>

          {isLoading ? (
            <div className="flex flex-col gap-4">
              <Skeleton className="h-11 w-72" />
              <Skeleton className="h-28 w-full" />
            </div>
          ) : errorMessage ? (
            <Empty>
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <Radio className="size-5" />
                </EmptyMedia>
                <EmptyTitle>Monitoramento indisponível</EmptyTitle>
                <EmptyDescription>{errorMessage}</EmptyDescription>
              </EmptyHeader>
              <Button type="button" variant="outline" className="min-h-11" onClick={() => void refreshAll()}>
                Tentar novamente
              </Button>
            </Empty>
          ) : (
            <Tabs
              value={activeTab}
              onValueChange={(nextTab) => {
                router.replace(`${basePath}?tab=${encodeURIComponent(nextTab)}`)
              }}
              className="w-full"
            >
              <TabsList className="flex min-h-11 flex-wrap gap-1">
                {TABS.map((tab) => (
                  <TabsTrigger key={tab.value} value={tab.value} className="min-h-10">
                    {tab.label}
                  </TabsTrigger>
                ))}
              </TabsList>

              <TabsContent value="visao-geral" className="mt-4">
                <DialerOverviewTab
                  overview={overview}
                  periodPreset={periodPreset}
                  onChangePeriod={setPeriodPreset}
                />
              </TabsContent>

              <TabsContent value="ao-vivo" className="mt-4">
                <DialerLiveTab live={live} isRefreshing={isRefreshing} onRefresh={refreshLive} />
              </TabsContent>

              <TabsContent value="radar" className="mt-4">
                <DialerRadarTab
                  radar={radar}
                  isSavingRules={isSavingRules}
                  onSaveRules={saveRadarRules}
                />
              </TabsContent>
            </Tabs>
          )}
        </div>
      </div>
    </div>
  )
}
