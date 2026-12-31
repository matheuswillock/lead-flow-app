"use client"

import { Clock } from "lucide-react"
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
import type { DialerSgsLoginSnapshotItem } from "../context/DialerOperacaoTypes"

interface DialerLoginTabProps {
  readonly snapshots: readonly DialerSgsLoginSnapshotItem[]
}

export function DialerLoginTab({ snapshots }: DialerLoginTabProps) {
  if (snapshots.length === 0) {
    return (
      <Empty>
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <Clock className="size-5" />
          </EmptyMedia>
          <EmptyTitle>Sem histórico de jornada</EmptyTitle>
          <EmptyDescription>
            Os snapshots diários consolidados pelo sistema aparecerão aqui após o fechamento do dia.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    )
  }

  const uniqueAgents = new Set(snapshots.map((s) => s.externalAgentId)).size
  const totalSpeakingMins = Math.round(
    snapshots.reduce((acc, s) => acc + s.speakingSeconds, 0) / 60,
  )
  const totalCalls = snapshots.reduce((acc, s) => acc + s.totalCalls, 0)
  const totalConversions = snapshots.reduce((acc, s) => acc + s.conversionCount, 0)

  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-2 divide-y divide-border border-y border-border sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        <div className="flex flex-col gap-1 py-3 sm:pr-4">
          <span className="text-xs text-muted-foreground">SDRs com registro</span>
          <span className="text-2xl font-bold tabular-nums">{uniqueAgents}</span>
        </div>
        <div className="flex flex-col gap-1 py-3 sm:px-4">
          <span className="text-xs text-muted-foreground">Tempo falado</span>
          <span className="text-2xl font-bold tabular-nums">{totalSpeakingMins} min</span>
        </div>
        <div className="flex flex-col gap-1 py-3 sm:px-4">
          <span className="text-xs text-muted-foreground">Ligações no período</span>
          <span className="text-2xl font-bold tabular-nums">{totalCalls}</span>
        </div>
        <div className="flex flex-col gap-1 py-3 sm:pl-4">
          <span className="text-xs text-muted-foreground">Reuniões registradas</span>
          <span className="text-2xl font-bold tabular-nums text-emerald-600">{totalConversions}</span>
        </div>
      </div>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="text-center align-middle">Data</TableHead>
            <TableHead className="text-center align-middle">Operador</TableHead>
            <TableHead className="text-center align-middle">Ligações</TableHead>
            <TableHead className="text-center align-middle">Atendidas</TableHead>
            <TableHead className="text-center align-middle">DMC</TableHead>
            <TableHead className="text-center align-middle">Conversões</TableHead>
            <TableHead className="text-center align-middle">Tempo falado</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {snapshots.map((item) => (
            <TableRow key={item.id}>
              <TableCell className="text-center align-middle tabular-nums text-muted-foreground">
                {item.snapshotDate}
              </TableCell>
              <TableCell className="text-center align-middle">
                <DialerOperatorIdentity name={item.agentName} />
              </TableCell>
              <TableCell className="text-center align-middle tabular-nums">
                {item.totalCalls}
              </TableCell>
              <TableCell className="text-center align-middle tabular-nums">
                {item.connectedCalls}
              </TableCell>
              <TableCell className="text-center align-middle tabular-nums">
                {item.dmcCount}
              </TableCell>
              <TableCell className="text-center align-middle font-semibold tabular-nums text-emerald-600">
                {item.conversionCount}
              </TableCell>
              <TableCell className="text-center align-middle tabular-nums">
                {Math.round(item.speakingSeconds / 60)} min
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
