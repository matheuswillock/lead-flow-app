"use client"

import { useState } from "react"
import { AlertTriangle, CheckCircle2, Settings2 } from "lucide-react"
import type {
  DialerRadarAlert,
  DialerRadarRulesConfig,
} from "@/app/api/services/dialer/IDialerRadarEvaluatorService"
import { Badge } from "@/components/reui/badge"
import { Button } from "@/components/reui/button"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/reui/empty"
import { DialerOperatorIdentity } from "../../../features/components/DialerOperatorIdentity"
import type { DialerSgsRadarData } from "../context/DialerAoVivoTypes"
import { DialerRadarRulesDialog } from "./DialerRadarRulesDialog"

interface DialerRadarTabProps {
  readonly radar: DialerSgsRadarData | null
  readonly isSavingRules: boolean
  readonly onSaveRules: (rules: DialerRadarRulesConfig) => Promise<boolean>
}

export function DialerRadarTab({
  radar,
  isSavingRules,
  onSaveRules,
}: DialerRadarTabProps) {
  const [rulesDialogOpen, setRulesDialogOpen] = useState(false)

  if (!radar) {
    return (
      <Empty>
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <AlertTriangle className="size-5" />
          </EmptyMedia>
          <EmptyTitle>Radar indisponível</EmptyTitle>
          <EmptyDescription>
            Não foi possível avaliar os indicadores operacionais do time no momento.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    )
  }

  const criticalCount = radar.alerts.filter((item) => item.severity === "critical").length
  const warningCount = radar.alerts.filter((item) => item.severity === "warning").length

  const ruleFrequency = new Map<string, number>()
  const alertsByAgent = new Map<number, DialerRadarAlert[]>()
  for (const alert of radar.alerts) {
    ruleFrequency.set(alert.title, (ruleFrequency.get(alert.title) ?? 0) + 1)
    const list = alertsByAgent.get(alert.externalAgentId) ?? []
    list.push(alert)
    alertsByAgent.set(alert.externalAgentId, list)
  }

  const frequentAlerts = Array.from(ruleFrequency.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
  const agentsWithCritical = Array.from(alertsByAgent.values()).filter((list) =>
    list.some((a) => a.severity === "critical"),
  ).length
  const agentsWithWarningOnly = Array.from(alertsByAgent.values()).filter(
    (list) => !list.some((a) => a.severity === "critical") && list.some((a) => a.severity === "warning"),
  ).length
  const healthyAgents = Math.max(
    0,
    radar.evaluatedAgentsCount - agentsWithCritical - agentsWithWarningOnly,
  )

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs text-muted-foreground">
          Radar dos SDRs · {radar.evaluatedAgentsCount} operador(es) avaliado(s)
        </div>
        <Button
          type="button"
          variant="outline"
          className="min-h-10 gap-2"
          onClick={() => setRulesDialogOpen(true)}
        >
          <Settings2 className="size-4" />
          Configurar 15 regras
        </Button>
      </div>

      {/* 4 KPIs do Radar no MVP */}
      <div className="grid grid-cols-2 divide-y divide-border border-y border-border sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        <div className="flex flex-col gap-1 py-3 sm:pr-4">
          <span className="text-xs text-muted-foreground">Ação imediata</span>
          <span className="text-2xl font-bold tabular-nums text-destructive">{agentsWithCritical}</span>
        </div>
        <div className="flex flex-col gap-1 py-3 sm:px-4">
          <span className="text-xs text-muted-foreground">Atenção</span>
          <span className="text-2xl font-bold tabular-nums text-amber-600">
            {agentsWithWarningOnly}
          </span>
        </div>
        <div className="flex flex-col gap-1 py-3 sm:px-4">
          <span className="text-xs text-muted-foreground">Em dia</span>
          <span className="text-2xl font-bold tabular-nums text-emerald-600">{healthyAgents}</span>
        </div>
        <div className="flex flex-col gap-1 py-3 sm:pl-4">
          <span className="text-xs text-muted-foreground">Total de alertas</span>
          <span className="text-2xl font-bold tabular-nums">
            {criticalCount + warningCount}
          </span>
        </div>
      </div>

      {/* Chips de alertas mais frequentes */}
      {frequentAlerts.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-muted-foreground">Alertas mais frequentes:</span>
          {frequentAlerts.map(([title, count]) => (
            <Badge key={title} variant="outline" className="gap-1.5">
              <span>{title}</span>
              <span className="font-bold tabular-nums">{count}</span>
            </Badge>
          ))}
        </div>
      )}

      {radar.alerts.length === 0 ? (
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <CheckCircle2 className="size-5 text-primary" />
            </EmptyMedia>
            <EmptyTitle>Operação em conformidade</EmptyTitle>
            <EmptyDescription>
              Nenhum desvio detectado frente às 15 regras configuradas para o time.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {Array.from(alertsByAgent.entries()).map(([agentId, agentAlerts]) => {
            const crit = agentAlerts.filter((a) => a.severity === "critical").length
            const warn = agentAlerts.filter((a) => a.severity === "warning").length
            return (
              <section
                key={agentId}
                className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-4"
              >
                <div className="flex items-center justify-between gap-3 border-b border-border pb-3">
                  <DialerOperatorIdentity name={`Operador #${agentId}`} />
                  <Badge variant={crit > 0 ? "destructive-light" : "warning-light"}>
                    {agentAlerts.length} alerta(s) · {crit} imediato · {warn} atenção
                  </Badge>
                </div>
                <div className="flex flex-col gap-2">
                  {agentAlerts.map((alert) => (
                    <div
                      key={`${alert.ruleNumber}-${alert.externalAgentId}`}
                      className="flex items-start justify-between gap-3 text-xs"
                    >
                      <div className="flex flex-col gap-0.5">
                        <span className="font-medium">
                          #{alert.ruleNumber} · {alert.title}
                        </span>
                        <span className="text-muted-foreground">{alert.message}</span>
                      </div>
                      <Badge
                        variant={alert.severity === "critical" ? "destructive-light" : "warning-light"}
                        className="shrink-0"
                      >
                        {alert.severity === "critical" ? "Ação imediata" : "Atenção"}
                      </Badge>
                    </div>
                  ))}
                </div>
              </section>
            )
          })}
        </div>
      )}

      <DialerRadarRulesDialog
        open={rulesDialogOpen}
        initialRules={radar.rules}
        isSaving={isSavingRules}
        onOpenChange={setRulesDialogOpen}
        onSave={onSaveRules}
      />
    </div>
  )
}
