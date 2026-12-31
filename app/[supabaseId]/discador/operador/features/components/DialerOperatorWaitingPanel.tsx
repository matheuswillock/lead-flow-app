"use client"

import { CalendarCheck2, Phone, Play, X } from "lucide-react"
import { WhatsAppAudioBubble } from "@/app/[supabaseId]/whatsapp/features/components/WhatsAppAudioBubble"
import { Button } from "@/components/reui/button"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/reui/table"
import { useDialerOperatorContext } from "../context/DialerOperatorContext"
import type { DialerOperatorCallHistoryItem } from "../context/DialerOperatorTypes"

const QUAL_PALETTE = [
  "#2f54eb",
  "#3c9a4f",
  "#dc7f2f",
  "#7f61a3",
  "#d9442f",
  "#0e7490",
  "#e0a823",
  "#64748b",
] as const

function formatDurationMinSec(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds))
  const mins = Math.floor(safe / 60)
  const secs = safe % 60
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`
}

function buildHourlyBuckets(calls: readonly DialerOperatorCallHistoryItem[]) {
  const counts: Record<number, number> = {}
  for (const call of calls) {
    const hour = Number(call.occurredAt.slice(11, 13))
    if (Number.isFinite(hour) && hour >= 0 && hour <= 23) {
      counts[hour] = (counts[hour] ?? 0) + 1
    }
  }
  const hours = Object.keys(counts).map(Number)
  const currentHour = new Date().getHours()
  const minHour = hours.length > 0 ? Math.min(...hours) : currentHour
  const maxHour = Math.max(minHour + 1, ...(hours.length > 0 ? hours : [currentHour]), currentHour)
  const maxVal = Math.max(1, ...Object.values(counts))
  const list: Array<{ hour: number; count: number; pct: number }> = []
  for (let h = minHour; h <= maxHour; h++) {
    const c = counts[h] ?? 0
    list.push({ hour: h, count: c, pct: Math.round((c / maxVal) * 100) })
  }
  return list
}

export function DialerOperatorWaitingPanel() {
  const {
    status,
    todayCalls,
    dialPhone,
    activeRecordingCallId,
    activeRecordingUrl,
    loadingRecordingCallId,
    loadRecording,
    clearRecording,
  } = useDialerOperatorContext()
  const isManual = status?.state === "manual"

  const cpcCount = todayCalls.filter((c) => c.isDmc).length
  const meetings = todayCalls.filter((c) => c.isConversion)
  const conversionPct = cpcCount > 0 ? Math.round((meetings.length * 1000) / cpcCount) / 10 : 0
  const speakingSeconds = todayCalls.reduce((acc, c) => acc + c.speakingSeconds, 0)
  const hourly = buildHourlyBuckets(todayCalls)

  const qualMap = new Map<string, { count: number; color: string | null }>()
  for (const call of todayCalls) {
    const name = call.qualificationName ?? "Sem qualificação"
    const prev = qualMap.get(name)
    qualMap.set(name, {
      count: (prev?.count ?? 0) + 1,
      color: prev?.color ?? call.qualificationColor,
    })
  }
  const qualBars = Array.from(qualMap.entries())
    .sort((a, b) => b[1].count - a[1].count)
    .slice(0, 6)
  const maxQualCount = Math.max(1, ...qualBars.map(([, v]) => v.count))

  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Bloco 1: Ligações */}
        <section className="rounded-2xl border border-border bg-card p-5">
          <div className="border-b border-border pb-3 text-sm font-semibold">Ligações</div>
          <div className="mt-4 flex items-center gap-6">
            <div>
              <div className="text-4xl font-semibold tracking-tight tabular-nums">
                {todayCalls.length}
              </div>
              <div className="mt-1 text-xs font-medium text-emerald-600">Realizadas hoje</div>
            </div>
            <div className="flex h-24 flex-1 items-end gap-1.5">
              {hourly.map((bucket) => (
                <div
                  key={bucket.hour}
                  className="flex h-full flex-1 flex-col items-center justify-end gap-1"
                  title={`${String(bucket.hour).padStart(2, "0")}:00 — ${bucket.count} ligação(ões)`}
                >
                  <div
                    className="w-full max-w-8 rounded-t bg-primary/80 transition-all"
                    style={{ height: `${Math.max(4, bucket.pct)}%` }}
                  />
                  <span className="text-[10px] text-muted-foreground tabular-nums">
                    {String(bucket.hour).padStart(2, "0")}h
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Bloco 2: Qualificações de hoje */}
        <section className="rounded-2xl border border-border bg-card p-5">
          <div className="border-b border-border pb-3 text-sm font-semibold">
            Qualificações de hoje
          </div>
          <div className="mt-4 flex items-center gap-6">
            <div>
              <div className="text-4xl font-semibold tracking-tight tabular-nums">
                {String(conversionPct).replace(".", ",")}%
              </div>
              <div className="mt-1 text-xs font-medium text-primary">Conversão sobre CPC</div>
              <div className="mt-0.5 text-xs text-muted-foreground">
                {meetings.length} de {cpcCount} CPC
              </div>
            </div>
            {qualBars.length === 0 ? (
              <div className="flex-1 text-center text-xs text-muted-foreground">
                Sem ligações qualificadas hoje.
              </div>
            ) : (
              <div className="flex h-32 flex-1 items-end gap-2 pb-1">
                {qualBars.map(([name, info], idx) => (
                  <div
                    key={name}
                    className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1.5"
                    title={`${name}: ${info.count}`}
                  >
                    <span className="text-[10px] leading-none text-muted-foreground tabular-nums">
                      {info.count}
                    </span>
                    <div className="flex min-h-0 w-full flex-1 items-end justify-center">
                      <div
                        className="w-full max-w-8 rounded-t"
                        style={{
                          height: `${Math.max(10, Math.round((info.count / maxQualCount) * 100))}%`,
                          backgroundColor: info.color ?? QUAL_PALETTE[idx % QUAL_PALETTE.length],
                        }}
                      />
                    </div>
                    <span className="w-full truncate text-center text-[11px] leading-normal text-muted-foreground">
                      {name}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Bloco 3: Tempo de atendimento hoje */}
        <section className="rounded-2xl border border-border bg-card p-5">
          <div className="border-b border-border pb-3 text-sm font-semibold">
            Tempo de atendimento hoje
          </div>
          <div className="mt-4 flex items-center gap-6">
            <div>
              <div className="text-4xl font-semibold tracking-tight tabular-nums">
                {formatDurationMinSec(speakingSeconds)}
              </div>
              <div className="mt-1 text-xs text-muted-foreground">Tempo falado</div>
            </div>
            <div className="flex-1">
              <div className="mb-2 flex justify-between text-xs text-muted-foreground">
                <span>Em ligação</span>
                <span>{todayCalls.length} chamada(s)</span>
              </div>
              <div className="h-3 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-primary transition-all"
                  style={{ width: speakingSeconds > 0 ? "100%" : "0%" }}
                />
              </div>
            </div>
          </div>
        </section>

        {/* Bloco 4: Reuniões agendadas hoje */}
        <section className="rounded-2xl border border-border bg-card p-5">
          <div className="flex items-center justify-between border-b border-border pb-3 text-sm font-semibold">
            <span>Reuniões agendadas hoje</span>
            <span className="tabular-nums text-muted-foreground">{meetings.length}</span>
          </div>
          {meetings.length === 0 ? (
            <div className="flex h-24 items-center justify-center text-xs text-muted-foreground">
              Nenhuma reunião agendada hoje ainda.
            </div>
          ) : (
            <div className="mt-3 flex max-h-32 flex-col divide-y divide-border overflow-auto">
              {meetings.map((item) => (
                <div key={item.id} className="flex items-center justify-between py-2 text-xs">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="font-semibold tabular-nums">
                      {item.occurredAt.slice(11, 16) || "—"}
                    </span>
                    <div className="min-w-0">
                      <div className="truncate font-medium">
                        {item.identifier ?? "Contato"}
                      </div>
                      <div className="text-muted-foreground tabular-nums">{item.phone}</div>
                    </div>
                  </div>
                  <CalendarCheck2 className="size-4 shrink-0 text-emerald-600" />
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Últimas ligações */}
      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold">Últimas ligações ({todayCalls.length})</h2>
        </div>

        {activeRecordingUrl && activeRecordingCallId ? (
          <div className="flex flex-col gap-2 border-y border-border bg-muted/30 px-4 py-3">
            <div className="flex items-center justify-between text-xs font-medium">
              <span>Gravação da ligação</span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={clearRecording}
                aria-label="Fechar reprodutor"
              >
                <X className="size-4" />
              </Button>
            </div>
            <WhatsAppAudioBubble
              key={activeRecordingCallId}
              src={activeRecordingUrl}
              seed={activeRecordingCallId}
              tone="inbound"
              label="gravação da ligação"
              className="w-full max-w-md"
            />
          </div>
        ) : null}

        {todayCalls.length === 0 ? (
          <p className="border-y border-border py-6 text-center text-sm text-muted-foreground">
            Nenhuma ligação hoje.
          </p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="text-center align-middle">Telefone</TableHead>
                <TableHead className="text-center align-middle">Identificador</TableHead>
                <TableHead className="text-center align-middle">Protocolo</TableHead>
                <TableHead className="text-center align-middle">Qualificação</TableHead>
                <TableHead className="text-center align-middle">Data e hora</TableHead>
                <TableHead className="text-center align-middle">Gravação</TableHead>
                {isManual ? <TableHead className="text-center align-middle">Ligar</TableHead> : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {todayCalls.slice(0, 20).map((call) => {
                const recTarget = call.protocol || call.id
                return (
                  <TableRow key={call.id}>
                    <TableCell className="text-center align-middle tabular-nums">{call.phone}</TableCell>
                    <TableCell className="text-center align-middle text-muted-foreground">
                      {call.identifier ?? "—"}
                    </TableCell>
                    <TableCell className="text-center align-middle tabular-nums text-muted-foreground">
                      {call.protocol ?? "—"}
                    </TableCell>
                    <TableCell className="text-center align-middle">
                      {call.qualificationName ?? "—"}
                    </TableCell>
                    <TableCell className="text-center align-middle tabular-nums text-muted-foreground">
                      {call.occurredAt ? call.occurredAt.slice(0, 16).replace("T", " ") : "—"}
                    </TableCell>
                    <TableCell className="text-center align-middle">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="min-h-8 gap-1.5"
                        disabled={loadingRecordingCallId === recTarget}
                        onClick={() => void loadRecording(recTarget)}
                      >
                        <Play className="size-3.5" />
                        {loadingRecordingCallId === recTarget ? "Carregando..." : "Ouvir"}
                      </Button>
                    </TableCell>
                    {isManual ? (
                      <TableCell className="text-center align-middle">
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          className="size-9"
                          aria-label={`Ligar para ${call.phone}`}
                          onClick={() => void dialPhone(call.phone)}
                        >
                          <Phone className="size-4" />
                        </Button>
                      </TableCell>
                    ) : null}
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        )}
      </section>
    </div>
  )
}
