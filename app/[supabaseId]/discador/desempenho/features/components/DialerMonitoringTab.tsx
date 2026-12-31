"use client"

import { useState } from "react"
import { ClipboardCheck, Headphones, Play, X } from "lucide-react"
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
import { Field, FieldLabel } from "@/components/reui/field"
import { Input } from "@/components/reui/input"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/reui/table"
import { Textarea } from "@/components/reui/textarea"
import { toast } from "@/components/smoothui/toast"
import { DialerOperatorIdentity } from "../../../features/components/DialerOperatorIdentity"
import type { DialerSgsRecordingAccess } from "../../../operacao/features/context/DialerOperacaoTypes"
import type { DialerAgentCallRow } from "../context/DialerDesempenhoTypes"

interface DialerMonitoringTabProps {
  readonly monitoring: readonly DialerAgentCallRow[]
  readonly activeRecordingCallId: string | null
  readonly activeRecording: DialerSgsRecordingAccess | null
  readonly loadingRecordingCallId: string | null
  readonly onLoadRecording: (callLogId: string) => Promise<void>
  readonly onClearRecording: () => void
}

interface SavedMonitoria {
  readonly id: string
  readonly callId: string
  readonly agentName: string
  readonly score: number
  readonly strength: string
  readonly improvement: string
  readonly actionPlan: string
  readonly createdAt: string
}

const STORAGE_KEY = "dialer:sgs-monitorias"

function readSavedMonitorias(): SavedMonitoria[] {
  if (typeof window === "undefined") return []
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    return raw ? (JSON.parse(raw) as SavedMonitoria[]) : []
  } catch {
    return []
  }
}

function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60)
  const secs = seconds % 60
  return `${mins}:${String(secs).padStart(2, "0")}`
}

export function DialerMonitoringTab({
  monitoring,
  activeRecordingCallId,
  activeRecording,
  loadingRecordingCallId,
  onLoadRecording,
  onClearRecording,
}: DialerMonitoringTabProps) {
  const [evaluatingRow, setEvaluatingRow] = useState<DialerAgentCallRow | null>(null)
  const [score, setScore] = useState("8")
  const [strength, setStrength] = useState("")
  const [improvement, setImprovement] = useState("")
  const [actionPlan, setActionPlan] = useState("")
  const [savedList, setSavedList] = useState<SavedMonitoria[]>(() => readSavedMonitorias())

  const handleSaveEvaluation = (e: React.FormEvent) => {
    e.preventDefault()
    if (!evaluatingRow) return
    const next: SavedMonitoria = {
      id: `${Date.now()}`,
      callId: evaluatingRow.id,
      agentName: evaluatingRow.agentName,
      score: Math.min(10, Math.max(0, Number(score) || 0)),
      strength: strength.trim(),
      improvement: improvement.trim(),
      actionPlan: actionPlan.trim(),
      createdAt: new Date().toISOString(),
    }
    const updated = [next, ...savedList].slice(0, 30)
    setSavedList(updated)
    if (typeof window !== "undefined") {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(updated))
    }
    toast.success("Monitoria registrada com sucesso.")
    setEvaluatingRow(null)
    setStrength("")
    setImprovement("")
    setActionPlan("")
  }

  if (monitoring.length === 0) {
    return (
      <Empty>
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <Headphones className="size-5" />
          </EmptyMedia>
          <EmptyTitle>Sem ligações elegíveis para monitoria</EmptyTitle>
          <EmptyDescription>
            Ligações atendidas com duração mínima de conversa aparecerão aqui para revisão de qualidade.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    )
  }

  return (
    <div className="flex flex-col gap-5">
      {activeRecording && activeRecordingCallId ? (
        <div className="flex flex-col gap-2 border-y border-border bg-muted/30 px-4 py-3">
          <div className="flex items-center justify-between text-xs font-medium">
            <span>Escuta de qualidade auditada</span>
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
            label="gravação da monitoria"
            className="w-full max-w-md"
          />
        </div>
      ) : null}

      {evaluatingRow ? (
        <form
          onSubmit={handleSaveEvaluation}
          className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-5"
        >
          <div className="flex items-center justify-between border-b border-border pb-3">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <ClipboardCheck className="size-4 text-primary" />
              <span>Lançar monitoria · {evaluatingRow.agentName} ({evaluatingRow.phone})</span>
            </div>
            <Button type="button" variant="ghost" size="sm" onClick={() => setEvaluatingRow(null)}>
              <X className="size-4" />
            </Button>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <Field>
              <FieldLabel htmlFor="mon-score">Nota geral (0 a 10)</FieldLabel>
              <Input
                id="mon-score"
                type="number"
                min={0}
                max={10}
                value={score}
                onChange={(e) => setScore(e.target.value)}
                className="min-h-10"
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="mon-action">Ação combinada</FieldLabel>
              <Input
                id="mon-action"
                value={actionPlan}
                onChange={(e) => setActionPlan(e.target.value)}
                placeholder="Ex.: Treinar contorno de objeção na abertura"
                className="min-h-10"
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="mon-strength">Ponto forte</FieldLabel>
              <Textarea
                id="mon-strength"
                rows={2}
                value={strength}
                onChange={(e) => setStrength(e.target.value)}
                placeholder="O que o operador executou bem..."
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="mon-improvement">Ponto a melhorar</FieldLabel>
              <Textarea
                id="mon-improvement"
                rows={2}
                value={improvement}
                onChange={(e) => setImprovement(e.target.value)}
                placeholder="O que precisa ajustar na abordagem..."
              />
            </Field>
          </div>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setEvaluatingRow(null)}>
              Cancelar
            </Button>
            <Button type="submit">Salvar monitoria</Button>
          </div>
        </form>
      ) : null}

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="text-center align-middle">Operador</TableHead>
            <TableHead className="text-center align-middle">Telefone</TableHead>
            <TableHead className="text-center align-middle">Qualificação</TableHead>
            <TableHead className="text-center align-middle">Duração</TableHead>
            <TableHead className="text-center align-middle">Ações</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {monitoring.map((row) => (
            <TableRow key={row.id}>
              <TableCell className="text-center align-middle">
                <DialerOperatorIdentity name={row.agentName} />
              </TableCell>
              <TableCell className="text-center align-middle tabular-nums">{row.phone}</TableCell>
              <TableCell className="text-center align-middle">
                <Badge variant="outline">{row.qualificationName ?? "Sem tabulação"}</Badge>
              </TableCell>
              <TableCell className="text-center align-middle tabular-nums text-muted-foreground">
                {formatDuration(row.speakingSeconds)}
              </TableCell>
              <TableCell className="text-center align-middle">
                <div className="inline-flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="min-h-9 gap-1.5"
                    disabled={loadingRecordingCallId === row.id}
                    onClick={() => void onLoadRecording(row.id)}
                  >
                    <Play className="size-3.5" />
                    {loadingRecordingCallId === row.id ? "Carregando..." : "Ouvir"}
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    className="min-h-9 gap-1.5"
                    onClick={() => setEvaluatingRow(row)}
                  >
                    <ClipboardCheck className="size-3.5" />
                    Avaliar
                  </Button>
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      {savedList.length > 0 ? (
        <div className="flex flex-col gap-2 border-t border-border pt-4">
          <h3 className="text-sm font-semibold">Monitorias lançadas ({savedList.length})</h3>
          <div className="grid gap-3 md:grid-cols-2">
            {savedList.slice(0, 6).map((item) => (
              <div key={item.id} className="rounded-xl border border-border bg-card p-3.5 text-xs">
                <div className="flex items-center justify-between font-semibold">
                  <span>{item.agentName}</span>
                  <Badge variant={item.score >= 7 ? "success-light" : "warning-light"}>
                    Nota {item.score}/10
                  </Badge>
                </div>
                {item.strength && (
                  <p className="mt-1.5 text-muted-foreground">
                    <strong>Ponto forte:</strong> {item.strength}
                  </p>
                )}
                {item.improvement && (
                  <p className="mt-1 text-muted-foreground">
                    <strong>Melhorar:</strong> {item.improvement}
                  </p>
                )}
                {item.actionPlan && (
                  <p className="mt-1 text-primary">
                    <strong>Ação:</strong> {item.actionPlan}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  )
}
