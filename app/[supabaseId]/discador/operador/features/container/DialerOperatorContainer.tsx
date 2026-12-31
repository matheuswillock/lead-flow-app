"use client"

import { Activity, BarChart3, Calendar, Headphones, LogOut, PhoneOff, RefreshCw } from "lucide-react"
import { Button } from "@/components/reui/button"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/reui/empty"
import { Skeleton } from "@/components/reui/skeleton"
import { DialerOperatorBreakPanel } from "../components/DialerOperatorBreakPanel"
import { DialerOperatorEnterCampaignCard } from "../components/DialerOperatorEnterCampaignCard"
import { DialerOperatorLeadWorkspace } from "../components/DialerOperatorLeadWorkspace"
import { DialerOperatorManualKeypad } from "../components/DialerOperatorManualKeypad"
import { DialerOperatorStatusBar } from "../components/DialerOperatorStatusBar"
import {
  DialerOperatorLogsView,
  DialerOperatorPerformanceView,
  DialerOperatorSchedulesView,
} from "../components/DialerOperatorSubViews"
import { DialerOperatorWaitingPanel } from "../components/DialerOperatorWaitingPanel"
import { useDialerOperatorContext } from "../context/DialerOperatorContext"
import type { DialerOperatorSubView } from "../context/DialerOperatorTypes"

const SUB_NAV: ReadonlyArray<{
  readonly id: DialerOperatorSubView
  readonly label: string
  readonly icon: typeof Headphones
}> = [
  { id: "auto", label: "Discador", icon: Headphones },
  { id: "schedules", label: "Agendamentos", icon: Calendar },
  { id: "performance", label: "Meu desempenho", icon: BarChart3 },
  { id: "logs", label: "Eventos", icon: Activity },
]

export function DialerOperatorContainer() {
  const {
    isLoading,
    isSubmitting,
    errorMessage,
    session,
    status,
    activeSubView,
    setActiveSubView,
    refreshSession,
    logoutCampaign,
  } = useDialerOperatorContext()

  if (isLoading) {
    return (
      <div className="flex w-full flex-col gap-6 px-4 py-6 md:px-8">
        <Skeleton className="h-16 w-full rounded-xl" />
        <div className="grid gap-6 lg:grid-cols-12">
          <Skeleton className="h-80 w-full rounded-xl lg:col-span-6" />
          <Skeleton className="h-80 w-full rounded-xl lg:col-span-6" />
        </div>
      </div>
    )
  }

  if (errorMessage) {
    return (
      <div className="flex w-full flex-col gap-4 px-4 py-6 md:px-8">
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <PhoneOff className="size-5" />
            </EmptyMedia>
            <EmptyTitle>Não foi possível carregar a discadora</EmptyTitle>
            <EmptyDescription>{errorMessage}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button type="button" className="min-h-11" onClick={() => void refreshSession()}>
              <RefreshCw data-icon="inline-start" className="size-4" />
              Tentar novamente
            </Button>
          </EmptyContent>
        </Empty>
      </div>
    )
  }

  if (!session?.enabled) {
    return (
      <div className="flex w-full flex-col gap-4 px-4 py-6 md:px-8">
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <PhoneOff className="size-5" />
            </EmptyMedia>
            <EmptyTitle>Discadora indisponível no seu perfil</EmptyTitle>
            <EmptyDescription>
              {session?.reason ??
                "Solicite ao gestor ou ao suporte do backoffice a vinculação de um ramal para este time."}
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      </div>
    )
  }

  const currentState = status?.state ?? "offline"
  const isLoggedIn = currentState !== "offline" && status?.campaignId !== null
  const currentCampaign =
    session.campaigns?.find((c) => c.id === status?.campaignId) ?? null

  const renderAutoWorkspace = () => {
    if (currentState === "on_call" || currentState === "acw") {
      return <DialerOperatorLeadWorkspace />
    }
    if (currentState === "work_break") {
      return <DialerOperatorBreakPanel />
    }
    if (currentState === "manual") {
      return <DialerOperatorManualKeypad />
    }
    if (currentState === "offline" || currentState === "connecting") {
      return <DialerOperatorEnterCampaignCard />
    }
    return <DialerOperatorWaitingPanel />
  }

  return (
    <div className="flex-1 min-w-0 flex flex-col">
      <div className="bg-grid">
        <div className="px-6 py-6 max-w-370 mx-auto w-full flex flex-col gap-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-col gap-1">
              <h1 className="font-display text-2xl font-bold leading-none tracking-tight">
                Operador da Discadora
              </h1>
              <p className="text-xs text-muted-foreground mt-1">
                Atendimento integrado com áudio nativo e atualização direta da ficha do lead no CRM.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-border bg-card p-1">
              {SUB_NAV.map((item) => {
                const Icon = item.icon
                const isActive = activeSubView === item.id
                return (
                  <Button
                    key={item.id}
                    type="button"
                    variant={isActive ? "default" : "ghost"}
                    size="sm"
                    className="min-h-9 gap-1.5"
                    onClick={() => setActiveSubView(item.id)}
                  >
                    <Icon className="size-3.5" />
                    {item.label}
                  </Button>
                )
              })}
            </div>
          </div>

          <DialerOperatorStatusBar />

          {activeSubView === "schedules" ? (
            <DialerOperatorSchedulesView />
          ) : activeSubView === "performance" ? (
            <DialerOperatorPerformanceView />
          ) : activeSubView === "logs" ? (
            <DialerOperatorLogsView />
          ) : (
            renderAutoWorkspace()
          )}

          {isLoggedIn && currentCampaign ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-2.5 text-xs">
              <span>
                Campanha ativa: <strong className="font-semibold">{currentCampaign.name}</strong>
              </span>
              <Button
                type="button"
                variant="destructive"
                size="sm"
                className="min-h-8 gap-1.5"
                disabled={isSubmitting}
                onClick={() => void logoutCampaign()}
              >
                <LogOut className="size-3.5" />
                Sair da campanha
              </Button>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  )
}
