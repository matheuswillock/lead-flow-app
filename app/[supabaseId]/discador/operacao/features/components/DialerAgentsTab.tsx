"use client"

import { Users } from "lucide-react"
import { Badge } from "@/components/reui/badge"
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
import { DialerOperatorIdentity } from "../../../features/components/DialerOperatorIdentity"
import type { DialerSgsAgentSummaryItem } from "../context/DialerOperacaoTypes"

interface DialerAgentsTabProps {
  readonly agents: readonly DialerSgsAgentSummaryItem[]
}

function resolveQuartileBadge(index: number, total: number) {
  if (total <= 1) return { label: "Melhor quartil", variant: "success-light" as const }
  const ratio = index / Math.max(1, total - 1)
  if (ratio <= 0.25) return { label: "Melhor quartil", variant: "success-light" as const }
  if (ratio <= 0.5) return { label: "Acima da média", variant: "info-light" as const }
  if (ratio <= 0.75) return { label: "Atenção", variant: "warning-light" as const }
  return { label: "Pior quartil", variant: "destructive-light" as const }
}

export function DialerAgentsTab({ agents }: DialerAgentsTabProps) {
  if (agents.length === 0) {
    return (
      <Empty>
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <Users className="size-5" />
          </EmptyMedia>
          <EmptyTitle>Nenhum agente atribuído</EmptyTitle>
          <EmptyDescription>
            Quando operadores do time receberem licenças da discadora, o resumo aparecerá aqui.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    )
  }

  const sorted = [...agents].sort((a, b) => b.conversionCalls - a.conversionCalls)

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead className="text-center align-middle">Operador</TableHead>
          <TableHead className="text-center align-middle">Faixa</TableHead>
          <TableHead className="text-center align-middle">Ramal</TableHead>
          <TableHead className="text-center align-middle">Ligações</TableHead>
          <TableHead className="text-center align-middle">Atendidas</TableHead>
          <TableHead className="text-center align-middle">CPC</TableHead>
          <TableHead className="text-center align-middle">Conv. / CPC</TableHead>
          <TableHead className="text-center align-middle">Reuniões</TableHead>
          <TableHead className="text-center align-middle">Falado</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {sorted.map((agent, idx) => {
          const quartile = resolveQuartileBadge(idx, sorted.length)
          const convPct =
            agent.dmcCalls > 0
              ? Math.round((agent.conversionCalls / agent.dmcCalls) * 1000) / 10
              : 0
          const speakingMins = Math.round(agent.totalSpeakingSeconds / 60)

          return (
            <TableRow key={agent.seatId}>
              <TableCell className="text-center align-middle">
                <DialerOperatorIdentity name={agent.agentName} />
              </TableCell>
              <TableCell className="text-center align-middle">
                <Badge
                  variant={quartile.variant}
                  className={quartile.variant === "info-light" ? "text-info" : ""}
                >
                  {quartile.label}
                </Badge>
              </TableCell>
              <TableCell className="text-center align-middle tabular-nums">
                <Badge variant="outline">{agent.extensionNumber ?? agent.externalAgentId}</Badge>
              </TableCell>
              <TableCell className="text-center align-middle tabular-nums">
                {agent.totalCalls}
              </TableCell>
              <TableCell className="text-center align-middle tabular-nums">
                {agent.connectedCalls}
              </TableCell>
              <TableCell className="text-center align-middle tabular-nums">
                {agent.dmcCalls}
              </TableCell>
              <TableCell className="text-center align-middle tabular-nums">
                {String(convPct).replace(".", ",")}%
              </TableCell>
              <TableCell className="text-center align-middle font-semibold tabular-nums text-emerald-600">
                {agent.conversionCalls}
              </TableCell>
              <TableCell className="text-center align-middle tabular-nums text-muted-foreground">
                {speakingMins} min
              </TableCell>
            </TableRow>
          )
        })}
      </TableBody>
    </Table>
  )
}
