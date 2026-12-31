"use client"

import { useState } from "react"
import { Play, PhoneOutgoing, Search, User, X } from "lucide-react"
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
import type {
  DialerSgsCallItem,
  DialerSgsCallsPage,
  DialerSgsRecordingAccess,
} from "../context/DialerOperacaoTypes"

interface DialerCallsTabProps {
  readonly calls: DialerSgsCallsPage | null
  readonly isLoadingCalls: boolean
  readonly search: string
  readonly page: number
  readonly pageSize: number
  readonly activeRecordingCallId: string | null
  readonly activeRecording: DialerSgsRecordingAccess | null
  readonly loadingRecordingCallId: string | null
  readonly onSearchChange: (value: string) => void
  readonly onPageChange: (page: number) => void
  readonly onLoadRecording: (callLogId: string) => Promise<void>
  readonly onClearRecording: () => void
}

const DIRECTION_LABEL: Record<DialerSgsCallItem["direction"], string> = {
  MANUAL: "Manual",
  PREDICTIVE: "Preditiva",
  INBOUND: "Receptiva",
}

function formatStartedAt(iso: string): string {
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

function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds))
  const mins = Math.floor(safe / 60)
  const secs = safe % 60
  return `${mins}:${String(secs).padStart(2, "0")}`
}

export function DialerCallsTab({
  calls,
  isLoadingCalls,
  search,
  page,
  pageSize,
  activeRecordingCallId,
  activeRecording,
  loadingRecordingCallId,
  onSearchChange,
  onPageChange,
  onLoadRecording,
  onClearRecording,
}: DialerCallsTabProps) {
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null)
  const items = calls?.items ?? []
  const total = calls?.total ?? 0
  const totalPages = Math.max(1, Math.ceil(total / pageSize))

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            placeholder="Buscar por telefone ou qualificação..."
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            className="min-h-11 pl-9"
          />
        </div>
        <span className="text-xs text-muted-foreground tabular-nums">
          {total} registro(s) encontrado(s)
        </span>
      </div>

      {activeRecording && activeRecordingCallId ? (
        <div className="flex flex-col gap-2 border-y border-border bg-muted/30 px-4 py-3">
          <div className="flex items-center justify-between text-xs font-medium">
            <span>Reprodução auditada da gravação</span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="min-h-10"
              onClick={onClearRecording}
              aria-label="Fechar reprodutor"
            >
              <X className="size-4" />
            </Button>
          </div>
          <WhatsAppAudioBubble
            key={activeRecordingCallId}
            src={activeRecording.url}
            seed={activeRecordingCallId}
            tone="inbound"
            label="gravação da ligação"
            className="w-full max-w-md"
          />
        </div>
      ) : null}

      {items.length === 0 ? (
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <PhoneOutgoing className="size-5" />
            </EmptyMedia>
            <EmptyTitle>Nenhuma ligação registrada</EmptyTitle>
            <EmptyDescription>
              As ligações recebidas via webhook da discadora aparecerão aqui com opção de escuta segura.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <>
          <div className="hidden md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="text-center align-middle">Data/Hora</TableHead>
                  <TableHead className="text-center align-middle">Telefone</TableHead>
                  <TableHead className="text-center align-middle">Modo</TableHead>
                  <TableHead className="text-center align-middle">Qualificação</TableHead>
                  <TableHead className="text-center align-middle">Duração</TableHead>
                  <TableHead className="text-center align-middle">Lead</TableHead>
                  <TableHead className="text-center align-middle">Gravação</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((call) => (
                  <TableRow key={call.id}>
                    <TableCell className="text-center align-middle tabular-nums text-muted-foreground">
                      {formatStartedAt(call.startedAt)}
                    </TableCell>
                    <TableCell className="text-center align-middle font-medium tabular-nums">
                      {call.phone}
                    </TableCell>
                    <TableCell className="text-center align-middle">
                      <Badge variant="outline">{DIRECTION_LABEL[call.direction]}</Badge>
                    </TableCell>
                    <TableCell className="text-center align-middle">
                      <div className="inline-flex flex-wrap items-center justify-center gap-1.5">
                        <span>{call.qualificationName ?? call.status}</span>
                        {call.isConversion ? (
                          <Badge variant="success-light">Conversão</Badge>
                        ) : call.isDmc ? (
                          <Badge variant="info-light">DMC</Badge>
                        ) : null}
                      </div>
                    </TableCell>
                    <TableCell className="text-center align-middle tabular-nums">
                      {formatDuration(call.speakingSeconds)}
                    </TableCell>
                    <TableCell className="text-center align-middle">
                      {call.leadId ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="min-h-10 gap-1.5"
                          onClick={() => setSelectedLeadId(call.leadId)}
                        >
                          <User className="size-3.5" />
                          Ver lead
                        </Button>
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell className="text-center align-middle">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="min-h-10 gap-1.5"
                        disabled={loadingRecordingCallId === call.id}
                        onClick={() => void onLoadRecording(call.id)}
                      >
                        <Play className="size-3.5" />
                        {loadingRecordingCallId === call.id ? "Carregando..." : "Ouvir"}
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <div className="divide-y divide-border border-y border-border md:hidden">
            {items.map((call) => (
              <div key={call.id} className="flex flex-col gap-2 py-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold tabular-nums">{call.phone}</span>
                  <Badge variant="outline">{DIRECTION_LABEL[call.direction]}</Badge>
                </div>
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>{formatStartedAt(call.startedAt)}</span>
                  <span className="tabular-nums">{formatDuration(call.speakingSeconds)}</span>
                </div>
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span>{call.qualificationName ?? call.status}</span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="min-h-11 gap-1.5"
                    disabled={loadingRecordingCallId === call.id}
                    onClick={() => void onLoadRecording(call.id)}
                  >
                    <Play className="size-3.5" />
                    {loadingRecordingCallId === call.id ? "Carregando..." : "Ouvir"}
                  </Button>
                </div>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between gap-2 pt-2">
            <span className="text-xs text-muted-foreground tabular-nums">
              Página {page} de {totalPages}
            </span>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                className="min-h-11"
                disabled={page <= 1 || isLoadingCalls}
                onClick={() => onPageChange(page - 1)}
              >
                Anterior
              </Button>
              <Button
                type="button"
                variant="outline"
                className="min-h-11"
                disabled={page >= totalPages || isLoadingCalls}
                onClick={() => onPageChange(page + 1)}
              >
                Próxima
              </Button>
            </div>
          </div>
        </>
      )}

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
