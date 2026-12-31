"use client"

import { useEffect, useState } from "react"
import { Copy, Download, FileText, Film, RefreshCw } from "lucide-react"
import { Badge } from "@/components/reui/badge"
import { Button } from "@/components/reui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/reui/dialog"
import { toast } from "@/components/smoothui/toast"
import {
  fetchStudioMeetRoomRecordings,
  retryStudioMeetTranscription,
  type StudioMeetRoomRecordingsDto,
} from "@/app/[supabaseId]/studio-meet/features/services/StudioMeetWorkspaceService"

interface StudioMeetRecordingDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  teamId: string
  supabaseId: string
  roomCode: string
  roomTitle: string
}

const TRANSCRIPTION_STATUS_LABEL: Record<string, string> = {
  pending: "Na fila de transcrição",
  processing: "Transcrevendo...",
  completed: "Transcrita",
  failed: "Falha na transcrição",
}

export function StudioMeetRecordingDialog({
  open,
  onOpenChange,
  teamId,
  supabaseId,
  roomCode,
  roomTitle,
}: StudioMeetRecordingDialogProps) {
  const [data, setData] = useState<StudioMeetRoomRecordingsDto | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [isRetrying, setIsRetrying] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [activePosition, setActivePosition] = useState(0)

  const loadRecordings = async () => {
    setIsLoading(true)
    setErrorMessage(null)
    try {
      const result = await fetchStudioMeetRoomRecordings(teamId, supabaseId, roomCode)
      setData(result)
      setActivePosition(result.chunks[0]?.position ?? 0)
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Erro ao carregar gravação.")
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    if (open) {
      void loadRecordings()
    }
  }, [open, roomCode, teamId, supabaseId])

  const activeChunk =
    data?.chunks.find((c) => c.position === activePosition) ?? data?.chunks[0] ?? null

  const handleVideoEnded = () => {
    if (!data || !activeChunk) return
    const currentIndex = data.chunks.findIndex((c) => c.position === activeChunk.position)
    const next = data.chunks[currentIndex + 1]
    if (next?.videoUrl) {
      setActivePosition(next.position)
    }
  }

  const handleCopyTranscription = async () => {
    if (!data?.transcription) return
    await navigator.clipboard.writeText(data.transcription)
    toast.success("Transcrição copiada.")
  }

  const handleRetryTranscription = async () => {
    setIsRetrying(true)
    try {
      await retryStudioMeetTranscription(teamId, supabaseId, roomCode)
      toast.success("Transcrição reenviada para a fila.")
      await loadRecordings()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Erro ao reprocessar transcrição.")
    } finally {
      setIsRetrying(false)
    }
  }

  const retentionText = (() => {
    if (!data) return null
    if (data.recordingStatus === "expired") {
      return "Os vídeos expiraram e foram removidos do armazenamento; a transcrição permanece salva."
    }
    if (data.recordingExpiresAt) {
      const formatted = new Date(data.recordingExpiresAt).toLocaleDateString("pt-BR")
      return `Vídeos salvos por ${data.retentionDays} dias (disponíveis até ${formatted}).`
    }
    return `Retenção configurada: ${data.retentionDays} dias após o encerramento.`
  })()

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Film className="size-4 text-primary" />
            Gravação e Transcrição — {roomTitle}
          </DialogTitle>
          <DialogDescription>
            {retentionText || "Carregando informações da gravação..."}
          </DialogDescription>
        </DialogHeader>

        {isLoading ? (
          <div className="py-10 text-center text-sm text-muted-foreground">
            Carregando gravação e transcrição...
          </div>
        ) : errorMessage ? (
          <div className="rounded-lg border border-destructive/40 bg-destructive/5 p-4 text-sm text-destructive">
            {errorMessage}
          </div>
        ) : data ? (
          <div className="space-y-5">
            {data.chunks.length > 0 ? (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {data.chunks.map((chunk) => (
                      <Button
                        key={chunk.id}
                        type="button"
                        size="sm"
                        variant={chunk.position === activeChunk?.position ? "default" : "outline"}
                        onClick={() => setActivePosition(chunk.position)}
                      >
                        Parte {chunk.position + 1}
                      </Button>
                    ))}
                  </div>

                  {activeChunk?.videoUrl && (
                    <Button type="button" size="sm" variant="outline" asChild>
                      <a
                        href={activeChunk.videoUrl}
                        download={`studio-meet-${roomCode}-parte-${activeChunk.position + 1}.webm`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        <Download className="size-4" />
                        Baixar parte {activeChunk.position + 1}
                      </a>
                    </Button>
                  )}
                </div>

                {activeChunk?.videoUrl ? (
                  <video
                    key={activeChunk.videoUrl}
                    src={activeChunk.videoUrl}
                    controls
                    onEnded={handleVideoEnded}
                    className="aspect-video w-full rounded-lg border bg-black"
                  />
                ) : (
                  <div className="rounded-lg border border-dashed py-10 text-center text-sm text-muted-foreground">
                    {data.recordingStatus === "expired"
                      ? "O arquivo de vídeo desta reunião já expirou."
                      : "Vídeo ainda não disponível para reprodução."}
                  </div>
                )}
              </div>
            ) : (
              <div className="rounded-lg border border-dashed py-8 text-center text-sm text-muted-foreground">
                Nenhum vídeo gravado encontrado para esta sala.
              </div>
            )}

            <div className="space-y-2 rounded-lg border p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <FileText className="size-4 text-primary" />
                  <h3 className="text-sm font-semibold">Transcrição da reunião</h3>
                  {data.transcriptionStatus && (
                    <Badge variant="secondary">
                      {TRANSCRIPTION_STATUS_LABEL[data.transcriptionStatus] ??
                        data.transcriptionStatus}
                    </Badge>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {data.transcriptionStatus === "failed" && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => void handleRetryTranscription()}
                      disabled={isRetrying}
                    >
                      <RefreshCw className={isRetrying ? "size-3.5 animate-spin" : "size-3.5"} />
                      Reprocessar
                    </Button>
                  )}
                  {data.transcription && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => void handleCopyTranscription()}
                    >
                      <Copy className="size-3.5" />
                      Copiar
                    </Button>
                  )}
                </div>
              </div>

              {data.transcriptionError && (
                <p className="text-xs text-destructive">{data.transcriptionError}</p>
              )}

              {data.transcription ? (
                <pre className="max-h-64 overflow-y-auto whitespace-pre-wrap rounded-md bg-muted/50 p-3 font-sans text-xs leading-relaxed">
                  {data.transcription}
                </pre>
              ) : (
                <p className="text-xs text-muted-foreground">
                  {data.transcriptionStatus === "pending" ||
                  data.transcriptionStatus === "processing"
                    ? "As partes de áudio estão sendo transcritas em fila. A transcrição completa aparecerá aqui e no card do lead quando 100% das partes forem concluídas."
                    : "Nenhuma transcrição disponível para esta sala."}
                </p>
              )}
            </div>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
