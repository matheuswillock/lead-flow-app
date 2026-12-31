"use client"

import { useMemo, useState } from "react"
import { CalendarCheck2, Play, Search, User, X } from "lucide-react"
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
import { Input } from "@/components/reui/input"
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
import type { DialerAgentCallRow } from "../context/DialerDesempenhoTypes"

interface DialerMeetingsTabProps {
  readonly meetings: readonly DialerAgentCallRow[]
  readonly activeRecordingCallId?: string | null
  readonly activeRecording?: DialerSgsRecordingAccess | null
  readonly loadingRecordingCallId?: string | null
  readonly onLoadRecording?: (callLogId: string) => Promise<void>
  readonly onClearRecording?: () => void
}

function formatDateTime(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return "—"
  return date.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "America/Sao_Paulo",
  })
}

function formatMinSec(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds))
  const mins = Math.floor(safe / 60)
  const secs = safe % 60
  return `${mins}:${String(secs).padStart(2, "0")}`
}

export function DialerMeetingsTab({
  meetings,
  activeRecordingCallId,
  activeRecording,
  loadingRecordingCallId,
  onLoadRecording,
  onClearRecording,
}: DialerMeetingsTabProps) {
  const [search, setSearch] = useState("")
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null)

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return meetings
    return meetings.filter(
      (m) => m.agentName.toLowerCase().includes(q) || m.phone.toLowerCase().includes(q),
    )
  }, [meetings, search])

  const shortCount = meetings.filter((m) => m.speakingSeconds < 150).length
  const avgSec =
    meetings.length > 0
      ? Math.round(meetings.reduce((acc, m) => acc + m.speakingSeconds, 0) / meetings.length)
      : 0

  if (meetings.length === 0) {
    return (
      <Empty>
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <CalendarCheck2 className="size-5" />
          </EmptyMedia>
          <EmptyTitle>Nenhuma reunião gerada no período</EmptyTitle>
          <EmptyDescription>
            As chamadas qualificadas como conversão na discadora aparecerão aqui.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    )
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-2 divide-y divide-border border-y border-border sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        <div className="flex flex-col gap-1 py-3 sm:pr-4">
          <span className="text-xs text-muted-foreground">Reuniões agendadas</span>
          <span className="text-2xl font-bold tabular-nums">{meetings.length}</span>
        </div>
        <div className="flex flex-col gap-1 py-3 sm:px-4">
          <span className="text-xs text-muted-foreground">Risco no-show (&lt; 2m30s)</span>
          <span className="text-2xl font-bold tabular-nums text-amber-600">{shortCount}</span>
        </div>
        <div className="flex flex-col gap-1 py-3 sm:pl-4">
          <span className="text-xs text-muted-foreground">TMA das reuniões</span>
          <span className="text-2xl font-bold tabular-nums">{formatMinSec(avgSec)}</span>
        </div>
      </div>

      <div className="relative max-w-sm">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar por operador ou telefone"
          className="min-h-10 pl-9"
        />
      </div>

      {activeRecording && activeRecordingCallId ? (
        <div className="flex flex-col gap-2 border-y border-border bg-muted/30 px-4 py-3">
          <div className="flex items-center justify-between text-xs font-medium">
            <span>Gravação da ligação de agendamento</span>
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

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="text-center align-middle">Data/Hora</TableHead>
            <TableHead className="text-center align-middle">Operador</TableHead>
            <TableHead className="text-center align-middle">Telefone</TableHead>
            <TableHead className="text-center align-middle">Duração</TableHead>
            <TableHead className="text-center align-middle">Qualificação</TableHead>
            <TableHead className="text-center align-middle">Lead</TableHead>
            {onLoadRecording ? (
              <TableHead className="text-center align-middle">Gravação</TableHead>
            ) : null}
          </TableRow>
        </TableHeader>
        <TableBody>
          {filtered.map((row) => (
            <TableRow key={row.id}>
              <TableCell className="text-center align-middle tabular-nums text-muted-foreground">
                {formatDateTime(row.startedAt)}
              </TableCell>
              <TableCell className="text-center align-middle">
                <DialerOperatorIdentity name={row.agentName} />
              </TableCell>
              <TableCell className="text-center align-middle tabular-nums">{row.phone}</TableCell>
              <TableCell className="text-center align-middle tabular-nums">
                {formatMinSec(row.speakingSeconds)}
              </TableCell>
              <TableCell className="text-center align-middle">
                <Badge variant="success-light">{row.qualificationName ?? "Convertida"}</Badge>
              </TableCell>
              <TableCell className="text-center align-middle">
                {row.leadId ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="min-h-8 gap-1.5"
                    onClick={() => setSelectedLeadId(row.leadId)}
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
