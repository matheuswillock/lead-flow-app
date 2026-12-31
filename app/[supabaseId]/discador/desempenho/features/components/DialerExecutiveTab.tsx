"use client"

import { useState } from "react"
import { BarChart3, Play, User, X } from "lucide-react"
import { WhatsAppAudioBubble } from "@/app/[supabaseId]/whatsapp/features/components/WhatsAppAudioBubble"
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
import { DialerLeadQuickDialog } from "../../../features/components/DialerLeadQuickDialog"
import { DialerOperatorIdentity } from "../../../features/components/DialerOperatorIdentity"
import type { DialerSgsRecordingAccess } from "../../../operacao/features/context/DialerOperacaoTypes"
import type { DialerExecutiveData } from "../context/DialerDesempenhoTypes"

interface DialerExecutiveTabProps {
  readonly executive: DialerExecutiveData | null
  readonly activeRecordingCallId?: string | null
  readonly activeRecording?: DialerSgsRecordingAccess | null
  readonly loadingRecordingCallId?: string | null
  readonly onLoadRecording?: (callLogId: string) => Promise<void>
  readonly onClearRecording?: () => void
}

function formatMinSec(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds))
  const mins = Math.floor(safe / 60)
  const secs = safe % 60
  return `${mins}:${String(secs).padStart(2, "0")}`
}

export function DialerExecutiveTab({
  executive,
  activeRecordingCallId,
  activeRecording,
  loadingRecordingCallId,
  onLoadRecording,
  onClearRecording,
}: DialerExecutiveTabProps) {
  if (!executive) {
    return (
      <Empty>
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <BarChart3 className="size-5" />
          </EmptyMedia>
          <EmptyTitle>Sem dados executivos</EmptyTitle>
          <EmptyDescription>
            Não há volume suficiente para compor a visão executiva neste período.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    )
  }

  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null)
  const avgMeeting = executive.summary.avgMeetingDurationSeconds ?? 0
  const shortMeetings = executive.shortMeetings ?? []

  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-2 divide-y divide-border border-y border-border sm:grid-cols-3 lg:grid-cols-6 lg:divide-x lg:divide-y-0">
        <div className="flex flex-col gap-1 py-4 lg:pr-4">
          <span className="text-xs text-muted-foreground">Reuniões</span>
          <span className="text-3xl font-bold tracking-tight tabular-nums">
            {executive.summary.conversionCalls}
          </span>
          <span className="text-xs text-muted-foreground">Agendadas no período</span>
        </div>

        <div className="flex flex-col gap-1 py-4 lg:px-4">
          <span className="text-xs text-muted-foreground">Conversão sobre CPC</span>
          <span className="text-3xl font-bold tracking-tight tabular-nums">
            {executive.summary.conversionOnDmcPct}%
          </span>
          <span className="text-xs text-muted-foreground">Meta de 20%</span>
        </div>

        <div className="flex flex-col gap-1 py-4 lg:px-4">
          <span className="text-xs text-muted-foreground">TMA da reunião</span>
          <span className="text-3xl font-bold tracking-tight tabular-nums">
            {formatMinSec(avgMeeting)}
          </span>
          <span className="text-xs text-muted-foreground">Ideal perto de 4:00</span>
        </div>

        <div className="flex flex-col gap-1 py-4 lg:px-4">
          <span className="text-xs text-muted-foreground">Discadas por reunião</span>
          <span className="text-3xl font-bold tracking-tight tabular-nums">
            {executive.summary.callsPerMeeting ?? 0}
          </span>
          <span className="text-xs text-muted-foreground">Esforço da discadora</span>
        </div>

        <div className="flex flex-col gap-1 py-4 lg:px-4">
          <span className="text-xs text-muted-foreground">CPC por reunião</span>
          <span className="text-3xl font-bold tracking-tight tabular-nums">
            {String(executive.summary.dmcPerMeeting ?? 0).replace(".", ",")}
          </span>
          <span className="text-xs text-muted-foreground">Decisores por reunião</span>
        </div>

        <div className="flex flex-col gap-1 py-4 lg:pl-4">
          <span className="text-xs text-muted-foreground">Celular na base</span>
          <span className="text-3xl font-bold tracking-tight tabular-nums">
            {String(executive.summary.mobilePct ?? 0).replace(".", ",")}%
          </span>
          <span className="text-xs text-muted-foreground">
            {executive.summary.totalCalls} discadas
          </span>
        </div>
      </div>

      <div className="flex flex-col gap-3">
        <h2 className="text-sm font-semibold">Evolução diária (America/Sao_Paulo)</h2>

        {executive.dailySeries.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhum dia com movimentação no período.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="text-center align-middle">Data</TableHead>
                <TableHead className="text-center align-middle">Ligações</TableHead>
                <TableHead className="text-center align-middle">Atendidas</TableHead>
                <TableHead className="text-center align-middle">DMC</TableHead>
                <TableHead className="text-center align-middle">Conversões</TableHead>
                <TableHead className="text-center align-middle">Minutos falados</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {executive.dailySeries.map((day) => (
                <TableRow key={day.date}>
                  <TableCell className="text-center align-middle font-medium tabular-nums">
                    {day.date}
                  </TableCell>
                  <TableCell className="text-center align-middle tabular-nums">
                    {day.totalCalls}
                  </TableCell>
                  <TableCell className="text-center align-middle tabular-nums">
                    {day.connectedCalls}
                  </TableCell>
                  <TableCell className="text-center align-middle tabular-nums">
                    {day.dmcCalls}
                  </TableCell>
                  <TableCell className="text-center align-middle font-semibold tabular-nums text-emerald-600">
                    {day.conversionCalls}
                  </TableCell>
                  <TableCell className="text-center align-middle tabular-nums text-muted-foreground">
                    {Math.round(day.speakingSeconds / 60)} min
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>

      {/* Reuniões curtas para avaliar (< 2m30s) */}
      <div className="flex flex-col gap-3 border-t border-border pt-5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold">
              Reuniões curtas para avaliar ({shortMeetings.length})
            </h2>
            <p className="text-xs text-muted-foreground">
              Menos de 2m30s de conversa representam maior risco de no-show.
            </p>
          </div>
        </div>

        {activeRecording && activeRecordingCallId ? (
          <div className="flex flex-col gap-2 border-y border-border bg-muted/30 px-4 py-3">
            <div className="flex items-center justify-between text-xs font-medium">
              <span>Escuta auditada</span>
              <Button type="button" variant="ghost" size="sm" onClick={onClearRecording}>
                <X className="size-4" />
              </Button>
            </div>
            <WhatsAppAudioBubble
              key={activeRecordingCallId}
              src={activeRecording.url}
              seed={activeRecordingCallId}
              tone="inbound"
              label="gravação da reunião"
              className="w-full max-w-md"
            />
          </div>
        ) : null}

        {shortMeetings.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            Nenhuma reunião curta (&lt; 2m30s) encontrada neste período.
          </p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="text-center align-middle">Data/Hora</TableHead>
                <TableHead className="text-center align-middle">Operador</TableHead>
                <TableHead className="text-center align-middle">Telefone</TableHead>
                <TableHead className="text-center align-middle">Conversa</TableHead>
                <TableHead className="text-center align-middle">Lead</TableHead>
                {onLoadRecording ? (
                  <TableHead className="text-center align-middle">Gravação</TableHead>
                ) : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {shortMeetings.map((row) => (
                <TableRow key={row.id}>
                  <TableCell className="text-center align-middle tabular-nums text-muted-foreground">
                    {new Date(row.startedAt).toLocaleString("pt-BR", {
                      day: "2-digit",
                      month: "2-digit",
                      hour: "2-digit",
                      minute: "2-digit",
                      timeZone: "America/Sao_Paulo",
                    })}
                  </TableCell>
                  <TableCell className="text-center align-middle">
                    <DialerOperatorIdentity name={row.agentName} />
                  </TableCell>
                  <TableCell className="text-center align-middle tabular-nums">
                    {row.phone}
                  </TableCell>
                  <TableCell className="text-center align-middle">
                    <Badge variant="destructive-light" className="tabular-nums">
                      {formatMinSec(row.speakingSeconds)}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-center align-middle">
                    {row.leadId ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="min-h-8 gap-1.5"
                        onClick={() => setSelectedLeadId(row.leadId ?? null)}
                      >
                        <User className="size-3.5" />
                        Ver lead
                      </Button>
                    ) : (
                      <span className="text-xs text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  {onLoadRecording ? (
                    <TableCell className="text-center align-middle">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="min-h-8 gap-1.5"
                        disabled={loadingRecordingCallId === row.id}
                        onClick={() => void onLoadRecording(row.id)}
                      >
                        <Play className="size-3.5" />
                        Ouvir
                      </Button>
                    </TableCell>
                  ) : null}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>

      <DialerLeadQuickDialog
        leadId={selectedLeadId}
        open={Boolean(selectedLeadId)}
        onOpenChange={(next) => {
          if (!next) setSelectedLeadId(null)
        }}
      />
    </div>
  )
}
