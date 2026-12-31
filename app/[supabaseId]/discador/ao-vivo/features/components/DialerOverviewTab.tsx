"use client"

import { AlertTriangle, CheckCircle2, Clock, PhoneCall, PhoneIncoming, TrendingUp } from "lucide-react"
import { Badge } from "@/components/reui/badge"
import { Button } from "@/components/reui/button"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/reui/empty"
import type {
  DialerSgsOverviewData,
  DialerSgsPeriodPreset,
} from "../context/DialerAoVivoTypes"

interface DialerOverviewTabProps {
  readonly overview: DialerSgsOverviewData | null
  readonly periodPreset: DialerSgsPeriodPreset
  readonly onChangePeriod: (preset: DialerSgsPeriodPreset) => void
}

const PERIOD_OPTIONS: ReadonlyArray<{ readonly value: DialerSgsPeriodPreset; readonly label: string }> = [
  { value: "today", label: "Hoje" },
  { value: "7d", label: "7 dias" },
  { value: "30d", label: "Mês" },
]

type QualificationBadgeVariant =
  | "success-light"
  | "info-light"
  | "warning-light"
  | "destructive-light"
  | "primary-light"
  | "focus-light"

const QUALIFICATION_FALLBACK_VARIANTS: readonly QualificationBadgeVariant[] = [
  "primary-light",
  "info-light",
  "focus-light",
  "warning-light",
]

function resolveQualificationBadgeVariant(name: string, index: number): QualificationBadgeVariant {
  const normalized = name.toLowerCase()
  if (/(reuni|agend|convers|venda|fechad|ganh)/.test(normalized)) return "success-light"
  if (/(retorn|follow|propost|duvid|interess)/.test(normalized)) return "info-light"
  if (/(caixa|ocup|não atend|nao atend|ausent|mudo)/.test(normalized)) return "warning-light"
  if (/(sem interess|recus|inválid|invalid|perdid|bloque|deslig)/.test(normalized)) {
    return "destructive-light"
  }
  return QUALIFICATION_FALLBACK_VARIANTS[index % QUALIFICATION_FALLBACK_VARIANTS.length]
}

function formatDurationSeconds(totalSeconds: number): string {
  const safe = Math.max(0, Math.round(totalSeconds))
  const hours = Math.floor(safe / 3600)
  const mins = Math.floor((safe % 3600) / 60)
  const secs = safe % 60
  if (hours > 0) return `${hours}h${String(mins).padStart(2, "0")}`
  return `${mins}m ${String(secs).padStart(2, "0")}s`
}

function buildPeriodDecisions(overview: DialerSgsOverviewData) {
  const cpcOnConnectedPct =
    overview.connectedCalls > 0
      ? Math.round((overview.dmcCalls / overview.connectedCalls) * 1000) / 10
      : 0
  const convOnDmcPct =
    overview.dmcCalls > 0
      ? Math.round((overview.conversionCalls / overview.dmcCalls) * 1000) / 10
      : 0

  const decisions: Array<{
    readonly title: string
    readonly detail: string
    readonly tone: "warning" | "ok"
  }> = []

  if (overview.connectedCalls > 0) {
    decisions.push({
      title: `CPC da operação em ${String(cpcOnConnectedPct).replace(".", ",")}%`,
      detail:
        cpcOnConnectedPct >= 20
          ? "Acima de 20%: boa qualidade de contato com decisores na lista."
          : cpcOnConnectedPct >= 10
            ? "Entre 10% e 20%: base razoável. Acompanhe as listas de pior completamento."
            : "Abaixo de 10%: priorize higienização de base e revisão das listas ativas.",
      tone: cpcOnConnectedPct >= 20 ? "ok" : "warning",
    })
  }

  if (overview.dmcCalls > 0) {
    decisions.push({
      title: `Conversão sobre CPC em ${String(convOnDmcPct).replace(".", ",")}%`,
      detail:
        convOnDmcPct >= 20
          ? "Meta de 20% atingida no período."
          : "Abaixo de 20%: o time fala com o decisor e não agenda. Ouça os perdidos e lance na Monitoria.",
      tone: convOnDmcPct >= 20 ? "ok" : "warning",
    })
  }

  return decisions
}

export function DialerOverviewTab({
  overview,
  periodPreset,
  onChangePeriod,
}: DialerOverviewTabProps) {
  const totalBase = overview && overview.totalCalls > 0 ? overview.totalCalls : 1
  const connectedBase = overview && overview.connectedCalls > 0 ? overview.connectedCalls : 1
  const dmcBase = overview && overview.dmcCalls > 0 ? overview.dmcCalls : 1

  const funnelSteps = overview
    ? [
        { label: "Discadas", value: overview.totalCalls, pct: 100 },
        {
          label: "Atendidas por agente",
          value: overview.connectedCalls,
          pct: Math.round((overview.connectedCalls / totalBase) * 1000) / 10,
        },
        {
          label: "CPC",
          value: overview.dmcCalls,
          pct: Math.round((overview.dmcCalls / connectedBase) * 1000) / 10,
        },
        {
          label: "Reuniões agendadas",
          value: overview.conversionCalls,
          pct: Math.round((overview.conversionCalls / dmcBase) * 1000) / 10,
        },
      ]
    : []

  const decisions = overview ? buildPeriodDecisions(overview) : []
  const cpcOnConnectedPct =
    overview && overview.connectedCalls > 0
      ? Math.round((overview.dmcCalls / overview.connectedCalls) * 1000) / 10
      : 0
  const convOnDmcPct =
    overview && overview.dmcCalls > 0
      ? Math.round((overview.conversionCalls / overview.dmcCalls) * 1000) / 10
      : 0
  const notAnsweredCount = overview ? Math.max(0, overview.totalCalls - overview.connectedCalls) : 0

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs text-muted-foreground">America/Sao_Paulo</div>
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filtro de período">
          {PERIOD_OPTIONS.map((option) => (
            <Button
              key={option.value}
              type="button"
              variant={periodPreset === option.value ? "default" : "outline"}
              className="min-h-10"
              onClick={() => onChangePeriod(option.value)}
            >
              {option.label}
            </Button>
          ))}
        </div>
      </div>

      {!overview ? (
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <PhoneCall className="size-5" />
            </EmptyMedia>
            <EmptyTitle>Sem métricas consolidadas</EmptyTitle>
            <EmptyDescription>
              As ligações realizadas na discadora aparecerão aqui automaticamente.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <>
          <div className="grid grid-cols-1 divide-y divide-border border-y border-border sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-5 lg:divide-x">
            <div className="flex flex-col gap-1 py-4 sm:pr-5">
              <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <PhoneCall className="size-3.5 text-primary" />
                Discadas
              </span>
              <span className="text-3xl font-bold tracking-tight tabular-nums">
                {overview.totalCalls}
              </span>
              <span className="text-xs text-muted-foreground">
                {notAnsweredCount} não atendidas
              </span>
            </div>

            <div className="flex flex-col gap-1 py-4 lg:px-5">
              <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <PhoneIncoming className="size-3.5 text-primary" />
                Atendidas
              </span>
              <span className="text-3xl font-bold tracking-tight tabular-nums">
                {overview.connectedCalls}
              </span>
              <span className="text-xs text-muted-foreground">
                {overview.connectionRatePct}% das discadas
              </span>
            </div>

            <div className="flex flex-col gap-1 py-4 sm:pr-5 lg:px-5">
              <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <TrendingUp className="size-3.5 text-primary" />
                CPC
              </span>
              <span className="text-3xl font-bold tracking-tight tabular-nums">
                {overview.dmcCalls}
              </span>
              <span className="text-xs text-muted-foreground">
                {String(cpcOnConnectedPct).replace(".", ",")}% das atendidas
              </span>
            </div>

            <div className="flex flex-col gap-1 py-4 lg:px-5">
              <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <CheckCircle2 className="size-3.5 text-emerald-600" />
                Reuniões agendadas
              </span>
              <span className="text-3xl font-bold tracking-tight tabular-nums">
                {overview.conversionCalls}
              </span>
              <span className="text-xs text-muted-foreground">
                {String(convOnDmcPct).replace(".", ",")}% dos CPC
              </span>
            </div>

            <div className="flex flex-col gap-1 py-4 lg:pl-5">
              <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Clock className="size-3.5 text-primary" />
                Tempo falado total
              </span>
              <span className="text-3xl font-bold tracking-tight tabular-nums">
                {formatDurationSeconds(overview.totalSpeakingSeconds)}
              </span>
              <span className="text-xs text-muted-foreground">
                {overview.assignedSeatsCount} operador(es) · TMA {formatDurationSeconds(overview.avgSpeakingSeconds)}
              </span>
            </div>
          </div>

          {/* Funil da discadora */}
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold">Funil da discadora</h2>
              <span className="text-xs text-muted-foreground">Percentual em relação à etapa anterior</span>
            </div>
            <div className="flex flex-col gap-3">
              {funnelSteps.map((step) => (
                <div key={step.label} className="grid grid-cols-12 items-center gap-3 text-sm">
                  <span className="col-span-4 font-medium sm:col-span-3">{step.label}</span>
                  <div className="col-span-5 h-3 overflow-hidden rounded-full bg-muted sm:col-span-7">
                    <div
                      className="h-full rounded-full bg-primary transition-all"
                      style={{ width: `${Math.min(100, Math.max(2, step.pct))}%` }}
                    />
                  </div>
                  <span className="col-span-3 text-right tabular-nums text-muted-foreground sm:col-span-2">
                    {step.value} ({String(step.pct).replace(".", ",")}%)
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Decisões do período + Resultado das discagens */}
          <div className="grid gap-6 border-t border-border pt-5 lg:grid-cols-12">
            <div className="flex flex-col gap-3 lg:col-span-7">
              <div>
                <h2 className="text-sm font-semibold">Decisões do período</h2>
                <p className="text-xs text-muted-foreground">
                  Leitura automática pelas regras operacionais da discadora.
                </p>
              </div>
              {decisions.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  Volume insuficiente para recomendações automáticas neste período.
                </p>
              ) : (
                <div className="flex flex-col gap-2.5">
                  {decisions.map((item) => (
                    <div
                      key={item.title}
                      className={`flex items-start gap-2.5 rounded-xl border p-3 text-xs ${
                        item.tone === "warning"
                          ? "border-amber-200 bg-amber-50/80 text-amber-950 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-100"
                          : "border-emerald-200 bg-emerald-50/80 text-emerald-950 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-100"
                      }`}
                    >
                      {item.tone === "warning" ? (
                        <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" />
                      ) : (
                        <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" />
                      )}
                      <div>
                        <div className="font-semibold">{item.title}</div>
                        <div className="mt-0.5 opacity-90">{item.detail}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex flex-col gap-3 lg:col-span-5">
              <h2 className="text-sm font-semibold">Resultado das discagens</h2>
              <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 text-xs">
                <div className="flex justify-between">
                  <span>Atendidas por agente</span>
                  <strong className="tabular-nums">
                    {overview.connectedCalls} ({overview.connectionRatePct}%)
                  </strong>
                </div>
                <div className="h-3 w-full overflow-hidden rounded-full bg-muted flex">
                  <div
                    className="h-full bg-primary"
                    style={{ width: `${overview.connectionRatePct}%` }}
                  />
                </div>
                <div className="flex justify-between text-muted-foreground">
                  <span>Outras (caixa postal, não atendidas ou falhas)</span>
                  <strong className="tabular-nums">
                    {notAnsweredCount} ({Math.max(0, 100 - overview.connectionRatePct)}%)
                  </strong>
                </div>
              </div>
            </div>
          </div>

          {/* Qualificações registradas */}
          <div className="flex flex-col gap-3 border-t border-border pt-5">
            <div>
              <h2 className="text-sm font-semibold">Qualificações registradas</h2>
              <p className="text-xs text-muted-foreground">
                Distribuição das tabulações recebidas em tempo real no período.
              </p>
            </div>
            {overview.byQualification.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Nenhuma qualificação registrada neste período.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {overview.byQualification.map((item, index) => (
                  <Badge
                    key={item.name}
                    variant={resolveQualificationBadgeVariant(item.name, index)}
                    size="lg"
                    radius="full"
                    className="gap-1.5 font-medium"
                  >
                    <span>{item.name}:</span>
                    <span className="font-bold tabular-nums">{item.count}</span>
                  </Badge>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  )
}
