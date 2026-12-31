"use client"

import { Headphones, RefreshCw, Users } from "lucide-react"
import { Badge } from "@/components/reui/badge"
import { Button } from "@/components/reui/button"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/reui/empty"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/reui/table"
import type { DialerAgentState } from "@/lib/dialer-provider/types"
import { DialerOperatorIdentity } from "../../../features/components/DialerOperatorIdentity"
import type { DialerSgsLiveData } from "../context/DialerAoVivoTypes"

interface DialerLiveTabProps {
  readonly live: DialerSgsLiveData | null
  readonly isRefreshing: boolean
  readonly onRefresh: () => Promise<void>
}

const STATE_BADGE_MAP: Record<
  DialerAgentState,
  {
    readonly label: string
    readonly variant: "success-light" | "warning-light" | "info-light" | "destructive-light" | "outline"
  }
> = {
  idle: { label: "Disponível", variant: "success-light" },
  connecting: { label: "Conectando", variant: "info-light" },
  on_call: { label: "Em ligação", variant: "info-light" },
  acw: { label: "TPA", variant: "warning-light" },
  manual: { label: "Manual", variant: "info-light" },
  work_break: { label: "Pausa", variant: "warning-light" },
  offline: { label: "Offline", variant: "outline" },
}

function formatStartedAt(startedAt: string | null): string {
  if (!startedAt) return "—"
  const date = new Date(startedAt)
  if (Number.isNaN(date.getTime())) return "—"
  return date.toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "America/Sao_Paulo",
  })
}

export function DialerLiveTab({ live, isRefreshing, onRefresh }: DialerLiveTabProps) {
  const agents = live?.agents ?? []

  const onCallCount = agents.filter((a) => a.state === "on_call").length
  const idleCount = agents.filter((a) => a.state === "idle" || a.state === "manual").length
  const acwCount = agents.filter((a) => a.state === "acw").length
  const breakCount = agents.filter((a) => a.state === "work_break").length
  const totalDmc = agents.reduce((acc, a) => acc + (a.todayDmc ?? 0), 0)
  const totalConv = agents.reduce((acc, a) => acc + (a.todayConversions ?? 0), 0)
  const convPct = totalDmc > 0 ? Math.round((totalConv / totalDmc) * 1000) / 10 : 0

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <Headphones className="size-4 text-primary" />
          <span>Agentes agora · números de hoje ({agents.length} alocados)</span>
        </div>
        <Button
          type="button"
          variant="outline"
          className="min-h-10 gap-2"
          disabled={isRefreshing}
          onClick={() => void onRefresh()}
        >
          <RefreshCw className={isRefreshing ? "size-4 animate-spin" : "size-4"} />
          Atualizar
        </Button>
      </div>

      {/* 6 KPIs ao vivo do MVP */}
      <div className="grid grid-cols-2 divide-y divide-border border-y border-border sm:grid-cols-3 lg:grid-cols-6 lg:divide-x lg:divide-y-0">
        <div className="flex flex-col gap-1 py-3 lg:pr-4">
          <span className="text-xs text-muted-foreground">Em ligação</span>
          <span className="text-2xl font-bold tabular-nums">{onCallCount}</span>
        </div>
        <div className="flex flex-col gap-1 py-3 lg:px-4">
          <span className="text-xs text-muted-foreground">Ociosos</span>
          <span className="text-2xl font-bold tabular-nums">{idleCount}</span>
        </div>
        <div className="flex flex-col gap-1 py-3 lg:px-4">
          <span className="text-xs text-muted-foreground">Em TPA</span>
          <span className="text-2xl font-bold tabular-nums">{acwCount}</span>
        </div>
        <div className="flex flex-col gap-1 py-3 lg:px-4">
          <span className="text-xs text-muted-foreground">Em intervalo</span>
          <span className="text-2xl font-bold tabular-nums">{breakCount}</span>
        </div>
        <div className="flex flex-col gap-1 py-3 lg:px-4">
          <span className="text-xs text-muted-foreground">Conversão sobre CPC</span>
          <span className="text-2xl font-bold tabular-nums">
            {String(convPct).replace(".", ",")}%
          </span>
        </div>
        <div className="flex flex-col gap-1 py-3 lg:pl-4">
          <span className="text-xs text-muted-foreground">Reuniões agendadas</span>
          <span className="text-2xl font-bold tabular-nums">{totalConv}</span>
        </div>
      </div>

      {agents.length === 0 ? (
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Users className="size-5" />
            </EmptyMedia>
            <EmptyTitle>Nenhum operador alocado</EmptyTitle>
            <EmptyDescription>
              Quando os operadores do time receberem licenças da discadora, o estado em tempo real aparecerá aqui.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="text-center align-middle">Operador</TableHead>
              <TableHead className="text-center align-middle">Status</TableHead>
              <TableHead className="text-center align-middle">Desde</TableHead>
              <TableHead className="text-center align-middle">Campanha</TableHead>
              <TableHead className="text-center align-middle">Falados</TableHead>
              <TableHead className="text-center align-middle">CPC</TableHead>
              <TableHead className="text-center align-middle">Conv.</TableHead>
              <TableHead className="text-center align-middle">Reuniões</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {agents.map((agent) => {
              const badge = STATE_BADGE_MAP[agent.state]
              return (
                <TableRow key={agent.seatId}>
                  <TableCell className="text-center align-middle">
                    <div className="flex flex-col items-center gap-0.5">
                      <DialerOperatorIdentity name={`Operador #${agent.externalAgentId}`} />
                      <span className="text-[11px] text-muted-foreground">
                        {agent.extensionNumber
                          ? `Ramal ${agent.extensionNumber}`
                          : "Sem ramal definido"}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell className="text-center align-middle">
                    <Badge variant={badge.variant}>{badge.label}</Badge>
                  </TableCell>
                  <TableCell className="text-center align-middle tabular-nums text-muted-foreground">
                    {formatStartedAt(agent.startedAt)}
                  </TableCell>
                  <TableCell className="text-center align-middle text-muted-foreground">
                    {agent.campaignName ?? "—"}
                  </TableCell>
                  <TableCell className="text-center align-middle tabular-nums">
                    {agent.todayConnected ?? 0}
                  </TableCell>
                  <TableCell className="text-center align-middle tabular-nums">
                    {agent.todayDmc ?? 0}
                  </TableCell>
                  <TableCell className="text-center align-middle tabular-nums">
                    {String(agent.todayConversionPct ?? 0).replace(".", ",")}%
                  </TableCell>
                  <TableCell className="text-center align-middle font-semibold tabular-nums">
                    {agent.todayConversions ?? 0}
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      )}
    </div>
  )
}
