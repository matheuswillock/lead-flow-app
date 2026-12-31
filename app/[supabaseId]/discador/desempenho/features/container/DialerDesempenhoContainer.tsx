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
import type { DialerSgsPeriodPreset } from "../../../ao-vivo/features/context/DialerAoVivoTypes"
import { DialerExecutiveTab } from "../components/DialerExecutiveTab"
import { DialerMeetingsTab } from "../components/DialerMeetingsTab"
import { DialerMonitoringTab } from "../components/DialerMonitoringTab"
import { DialerRankingTab } from "../components/DialerRankingTab"
import { useDialerDesempenhoContext } from "../context/DialerDesempenhoContext"

const TABS = [
  { value: "ranking", label: "Ranking" },
  { value: "executivo", label: "Executivo" },
  { value: "reunioes", label: "Reuniões" },
  { value: "monitoria", label: "Monitoria" },
] as const

const PERIOD_OPTIONS: ReadonlyArray<{ readonly value: DialerSgsPeriodPreset; readonly label: string }> = [
  { value: "today", label: "Hoje" },
  { value: "7d", label: "Últimos 7 dias" },
  { value: "30d", label: "Últimos 30 dias" },
]

export function DialerDesempenhoContainer() {
  const params = useParams<{ supabaseId: string }>()
  const router = useRouter()
  const searchParams = useSearchParams()
  const {
    isLoading,
    errorMessage,
    periodPreset,
    ranking,
    executive,
    meetings,
    monitoring,
    activeRecordingCallId,
    activeRecording,
    loadingRecordingCallId,
    setPeriodPreset,
    refreshAll,
    loadRecording,
    clearRecording,
  } = useDialerDesempenhoContext()

  const requestedTab = searchParams.get("tab")
  const activeTab =
    TABS.some((t) => t.value === requestedTab) && requestedTab ? requestedTab : "ranking"

  const basePath = `/${params.supabaseId}/discador/desempenho`

  return (
    <div className="flex-1 min-w-0 flex flex-col">
      <div className="bg-grid">
        <div className="px-6 py-6 max-w-370 mx-auto w-full flex flex-col gap-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="flex flex-col gap-1">
              <h1 className="font-display text-2xl font-bold leading-none tracking-tight">
                Desempenho da discadora
              </h1>
              <p className="text-xs text-muted-foreground mt-1">
                Ranking comercial, visão executiva, reuniões geradas e monitoria auditada.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filtro de período">
              {PERIOD_OPTIONS.map((option) => (
                <Button
                  key={option.value}
                  type="button"
                  variant={periodPreset === option.value ? "default" : "outline"}
                  className="min-h-11"
                  onClick={() => setPeriodPreset(option.value)}
                >
                  {option.label}
                </Button>
              ))}
            </div>
          </div>

          {isLoading ? (
            <div className="flex flex-col gap-4">
              <Skeleton className="h-11 w-80" />
              <Skeleton className="h-64 w-full" />
            </div>
          ) : errorMessage ? (
            <Empty>
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <Radio className="size-5" />
                </EmptyMedia>
                <EmptyTitle>Desempenho indisponível</EmptyTitle>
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

              <TabsContent value="ranking" className="mt-4">
                <DialerRankingTab ranking={ranking} />
              </TabsContent>

              <TabsContent value="executivo" className="mt-4">
                <DialerExecutiveTab
                  executive={executive}
                  activeRecordingCallId={activeRecordingCallId}
                  activeRecording={activeRecording}
                  loadingRecordingCallId={loadingRecordingCallId}
                  onLoadRecording={loadRecording}
                  onClearRecording={clearRecording}
                />
              </TabsContent>

              <TabsContent value="reunioes" className="mt-4">
                <DialerMeetingsTab
                  meetings={meetings}
                  activeRecordingCallId={activeRecordingCallId}
                  activeRecording={activeRecording}
                  loadingRecordingCallId={loadingRecordingCallId}
                  onLoadRecording={loadRecording}
                  onClearRecording={clearRecording}
                />
              </TabsContent>

              <TabsContent value="monitoria" className="mt-4">
                <DialerMonitoringTab
                  monitoring={monitoring}
                  activeRecordingCallId={activeRecordingCallId}
                  activeRecording={activeRecording}
                  loadingRecordingCallId={loadingRecordingCallId}
                  onLoadRecording={loadRecording}
                  onClearRecording={clearRecording}
                />
              </TabsContent>
            </Tabs>
          )}
        </div>
      </div>
    </div>
  )
}
