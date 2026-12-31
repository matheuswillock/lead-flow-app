"use client"

import { useState } from "react"
import { Trophy } from "lucide-react"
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
import { DialerOperatorIdentity } from "../../../features/components/DialerOperatorIdentity"
import type { DialerRankingRow } from "../context/DialerDesempenhoTypes"

interface DialerRankingTabProps {
  readonly ranking: readonly DialerRankingRow[]
}

function formatTma(seconds: number): string {
  const mins = Math.floor(seconds / 60)
  const secs = seconds % 60
  return `${mins}m ${String(secs).padStart(2, "0")}s`
}

export function DialerRankingTab({ ranking }: DialerRankingTabProps) {
  const [sortBy, setSortBy] = useState<"conversions" | "conversionRate">("conversions")

  if (ranking.length === 0) {
    return (
      <Empty>
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <Trophy className="size-5" />
          </EmptyMedia>
          <EmptyTitle>Sem ranking no período</EmptyTitle>
          <EmptyDescription>
            Nenhuma ligação foi registrada pelos operadores no intervalo selecionado.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    )
  }

  const sorted = [...ranking].sort((a, b) =>
    sortBy === "conversions"
      ? b.conversionCalls - a.conversionCalls
      : b.conversionRatePct - a.conversionRatePct,
  )
  const maxMeetings = Math.max(1, ...sorted.map((r) => r.conversionCalls))
  const maxConvPct = Math.max(1, ...sorted.map((r) => r.conversionRatePct))

  return (
    <div className="flex flex-col gap-6">
      {/* Gráfico Reuniões por SDR (MVP) */}
      <div className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold">Reuniões por SDR</h2>
            <p className="text-xs text-muted-foreground">Conversão sobre CPC abaixo do nome</p>
          </div>
        </div>
        <div className="flex h-44 items-end gap-4 pt-4">
          {sorted.map((row) => {
            const heightPct = Math.max(8, Math.round((row.conversionCalls / maxMeetings) * 100))
            return (
              <div
                key={row.externalAgentId}
                className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1.5"
              >
                <span className="text-xs font-semibold tabular-nums">{row.conversionCalls}</span>
                <div
                  className="w-full max-w-10 rounded-t-md bg-primary transition-all"
                  style={{ height: `${heightPct}%` }}
                />
                <span className="w-full truncate text-center text-xs font-medium">
                  {row.agentName.split(" ")[0]}
                </span>
                <span className="text-[11px] tabular-nums text-muted-foreground">
                  {row.conversionRatePct}%
                </span>
              </div>
            )
          })}
        </div>
      </div>

      {/* Tabela Ranking por SDR com toggle Reuniões / Conversão */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-semibold">Ranking por SDR</h2>
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              size="sm"
              variant={sortBy === "conversions" ? "default" : "outline"}
              onClick={() => setSortBy("conversions")}
            >
              Reuniões
            </Button>
            <Button
              type="button"
              size="sm"
              variant={sortBy === "conversionRate" ? "default" : "outline"}
              onClick={() => setSortBy("conversionRate")}
            >
              Conversão sobre CPC
            </Button>
          </div>
        </div>

        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="text-center align-middle">#</TableHead>
              <TableHead className="text-center align-middle">Operador</TableHead>
              <TableHead className="text-center align-middle">Progresso</TableHead>
              <TableHead className="text-center align-middle">Reuniões</TableHead>
              <TableHead className="text-center align-middle">CPC</TableHead>
              <TableHead className="text-center align-middle">Conv. sobre CPC</TableHead>
              <TableHead className="text-center align-middle">Atendidas</TableHead>
              <TableHead className="text-center align-middle">TMA</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {sorted.map((row, index) => {
              const barPct =
                sortBy === "conversions"
                  ? Math.round((row.conversionCalls / maxMeetings) * 100)
                  : Math.round((row.conversionRatePct / maxConvPct) * 100)
              return (
                <TableRow key={row.externalAgentId}>
                  <TableCell className="text-center align-middle font-semibold tabular-nums">
                    {String(index + 1).padStart(2, "0")}
                  </TableCell>
                  <TableCell className="text-center align-middle">
                    <DialerOperatorIdentity name={row.agentName} />
                  </TableCell>
                  <TableCell className="align-middle">
                    <div className="mx-auto h-2.5 w-36 overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-primary"
                        style={{ width: `${Math.max(4, barPct)}%` }}
                      />
                    </div>
                  </TableCell>
                  <TableCell className="text-center align-middle">
                    <Badge variant="success-light" className="tabular-nums">
                      {row.conversionCalls}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-center align-middle tabular-nums">
                    {row.dmcCalls}
                  </TableCell>
                  <TableCell className="text-center align-middle tabular-nums">
                    {row.conversionRatePct}%
                  </TableCell>
                  <TableCell className="text-center align-middle tabular-nums">
                    {row.connectedCalls}
                  </TableCell>
                  <TableCell className="text-center align-middle tabular-nums text-muted-foreground">
                    {formatTma(row.avgSpeakingSeconds)}
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}
