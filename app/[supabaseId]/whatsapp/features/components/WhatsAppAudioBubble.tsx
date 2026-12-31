"use client"

import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react"
import { FileText, Loader2, Pause, Play, RotateCcw } from "lucide-react"
import { Button } from "@/components/reui/button"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/reui/tooltip"
import ButtonCopy from "@/components/smoothui/button-copy"
import { cn } from "@/lib/utils"
import type { WhatsAppTranscriptionStatus } from "../context/WhatsAppStudioTypes"
import { formatRecordingTime } from "../hooks/voiceRecorderState"

const BAR_COUNT = 30
const SEEK_STEP_SECONDS = 5
// Avisa os outros players da página: um áudio por vez.
const PLAY_EVENT = "whatsapp-studio:audio-play"

/** Alturas (0.2–1) estáveis por mensagem: sem `Math.random` e sem baixar o áudio para desenhar. */
export function waveformBars(seed: string, count = BAR_COUNT): number[] {
  let hash = 2166136261
  for (let index = 0; index < seed.length; index += 1) {
    hash ^= seed.charCodeAt(index)
    hash = Math.imul(hash, 16777619)
  }
  const bars: number[] = []
  for (let index = 0; index < count; index += 1) {
    hash ^= hash << 13
    hash ^= hash >>> 17
    hash ^= hash << 5
    bars.push(0.2 + ((hash >>> 0) % 1000) / 1250)
  }
  return bars
}

function formatSeconds(seconds: number): string {
  return formatRecordingTime(seconds * 1000)
}

interface WhatsAppAudioBubbleProps {
  src: string
  /** Base do formato das ondas (id da mensagem ou do anexo). */
  seed: string
  tone: "outbound" | "inbound"
  /** Nome falado nos rótulos de acessibilidade, ex.: "áudio de Maria". */
  label: string
  transcription?: string | null
  transcriptionStatus?: WhatsAppTranscriptionStatus | null
  transcriptionError?: string | null
  transcriptionAttempts?: number
  canTranscribe?: boolean
  canViewTranscription?: boolean
  onTranscribe?: (options?: { regenerate?: boolean }) => void
  className?: string
}

const MAX_TRANSCRIPTION_ATTEMPTS = 3

export function WhatsAppAudioBubble({
  src,
  seed,
  tone,
  label,
  transcription = null,
  transcriptionStatus = null,
  transcriptionError = null,
  transcriptionAttempts = 0,
  canTranscribe = false,
  canViewTranscription = false,
  onTranscribe,
  className,
}: WhatsAppAudioBubbleProps) {
  const audioRef = useRef<HTMLAudioElement>(null)
  const [isPlaying, setIsPlaying] = useState(false)
  const [currentSeconds, setCurrentSeconds] = useState(0)
  const [durationSeconds, setDurationSeconds] = useState<number | null>(null)
  const [failed, setFailed] = useState(false)
  const bars = useMemo(() => waveformBars(seed), [seed])
  const progress = durationSeconds ? Math.min(1, currentSeconds / durationSeconds) : 0

  useEffect(() => {
    const pauseWhenAnotherPlays = (event: Event) => {
      const audio = audioRef.current
      if (audio && (event as CustomEvent<HTMLAudioElement>).detail !== audio) audio.pause()
    }
    document.addEventListener(PLAY_EVENT, pauseWhenAnotherPlays)
    return () => document.removeEventListener(PLAY_EVENT, pauseWhenAnotherPlays)
  }, [])

  const togglePlayback = () => {
    const audio = audioRef.current
    if (!audio) return
    if (!audio.paused) {
      audio.pause()
      return
    }
    document.dispatchEvent(new CustomEvent(PLAY_EVENT, { detail: audio }))
    void audio.play().catch(() => setFailed(true))
  }

  const seekToSeconds = (seconds: number) => {
    const audio = audioRef.current
    if (!audio || !durationSeconds) return
    const clamped = Math.max(0, Math.min(durationSeconds, seconds))
    audio.currentTime = clamped
    setCurrentSeconds(clamped)
  }

  const handleWavePointer = (event: PointerEvent<HTMLDivElement>) => {
    if (!durationSeconds) return
    const rect = event.currentTarget.getBoundingClientRect()
    if (rect.width <= 0) return
    seekToSeconds(((event.clientX - rect.left) / rect.width) * durationSeconds)
  }

  const handleWaveKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "ArrowRight") seekToSeconds(currentSeconds + SEEK_STEP_SECONDS)
    else if (event.key === "ArrowLeft") seekToSeconds(currentSeconds - SEEK_STEP_SECONDS)
    else if (event.key === "Home") seekToSeconds(0)
    else if (event.key === "End" && durationSeconds) seekToSeconds(durationSeconds)
    else return
    event.preventDefault()
  }

  const surface =
    tone === "outbound"
      ? "border-primary/25 bg-[color-mix(in_oklab,var(--primary)_16%,var(--card))]"
      : "border-border/70 bg-card"

  const showTranscriptionArea =
    !failed &&
    (canTranscribe ||
      (canViewTranscription && Boolean(transcriptionStatus || transcription)))

  return (
    <div
      data-slot="audio-bubble"
      className={cn("flex w-72 max-w-full flex-col gap-2 rounded-xl border px-3 py-2", surface, className)}
    >
      <div className="flex w-full items-center gap-3">
        <audio
          ref={audioRef}
          src={src}
          preload="metadata"
          onLoadedMetadata={(event) => {
            const { duration } = event.currentTarget
            setDurationSeconds(Number.isFinite(duration) && duration > 0 ? duration : null)
          }}
          onTimeUpdate={(event) => setCurrentSeconds(event.currentTarget.currentTime)}
          onPlay={() => setIsPlaying(true)}
          onPause={() => setIsPlaying(false)}
          onEnded={(event) => {
            event.currentTarget.currentTime = 0
            setCurrentSeconds(0)
            setIsPlaying(false)
          }}
          onError={() => setFailed(true)}
        />

        {failed ? (
          <p className="py-1.5 text-sm text-muted-foreground">Áudio indisponível</p>
        ) : (
          <>
            <Button
              type="button"
              size="icon-sm"
              aria-label={isPlaying ? `Pausar ${label}` : `Ouvir ${label}`}
              onClick={togglePlayback}
              className="rounded-full [@media(pointer:coarse)]:size-11"
            >
              {isPlaying ? (
                <Pause aria-hidden="true" className="fill-current" />
              ) : (
                <Play aria-hidden="true" className="translate-x-px fill-current" />
              )}
            </Button>

            <div
              role="slider"
              tabIndex={0}
              aria-label={`Posição do ${label}`}
              aria-valuemin={0}
              aria-valuemax={Math.round(durationSeconds ?? 0)}
              aria-valuenow={Math.round(currentSeconds)}
              aria-valuetext={`${formatSeconds(currentSeconds)} de ${durationSeconds ? formatSeconds(durationSeconds) : "duração desconhecida"}`}
              onPointerDown={handleWavePointer}
              onKeyDown={handleWaveKey}
              className="flex h-8 min-w-0 flex-1 cursor-pointer items-center justify-between rounded-md outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              {bars.map((height, index) => (
                <span
                  key={index}
                  aria-hidden="true"
                  className={cn(
                    "w-0.5 rounded-full transition-colors duration-150 motion-reduce:transition-none",
                    (index + 0.5) / bars.length <= progress ? "bg-primary" : "bg-foreground/25",
                  )}
                  style={{ height: `${Math.round(height * 100)}%` }}
                />
              ))}
            </div>

            <span className="shrink-0 font-mono text-[11px] tabular-nums text-foreground/70">
              {formatSeconds(currentSeconds)} / {durationSeconds ? formatSeconds(durationSeconds) : "--:--"}
            </span>
          </>
        )}
      </div>

      {showTranscriptionArea ? (
        <div
          data-slot="audio-transcription"
          className="border-t border-border/50 pt-1.5 text-xs text-foreground/90"
        >
          {transcriptionStatus === "pending" || transcriptionStatus === "processing" ? (
            <div className="flex items-center gap-1.5 text-muted-foreground" aria-live="polite">
              <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
              <span>
                {transcriptionStatus === "pending"
                  ? "Na fila para transcrição..."
                  : "Gerando transcrição..."}
              </span>
            </div>
          ) : transcriptionStatus === "completed" && transcription ? (
            <div className="flex flex-col gap-1.5">
              <p className="whitespace-pre-wrap break-words leading-relaxed">{transcription}</p>
              <div className="flex items-center justify-end gap-1">
                <ButtonCopy
                  size="compact"
                  label="Copiar transcrição"
                  onCopy={() => navigator.clipboard.writeText(transcription)}
                />
                {canTranscribe && onTranscribe ? (
                  (() => {
                    const effectiveAttempts = Math.max(1, transcriptionAttempts)
                    const reachedLimit = effectiveAttempts >= MAX_TRANSCRIPTION_ATTEMPTS
                    const tooltipText = reachedLimit
                      ? "Limite de 3 transcrições atingido"
                      : `Regenerar transcrição (${effectiveAttempts}/${MAX_TRANSCRIPTION_ATTEMPTS})`
                    return (
                      <TooltipProvider delayDuration={150}>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <span className="inline-flex">
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-xs"
                                aria-label={tooltipText}
                                disabled={reachedLimit}
                                onClick={() => onTranscribe({ regenerate: true })}
                                className="size-6 text-muted-foreground hover:text-foreground disabled:opacity-40"
                              >
                                <RotateCcw className="size-3" aria-hidden="true" />
                              </Button>
                            </span>
                          </TooltipTrigger>
                          <TooltipContent>{tooltipText}</TooltipContent>
                        </Tooltip>
                      </TooltipProvider>
                    )
                  })()
                ) : null}
              </div>
            </div>
          ) : transcriptionStatus === "failed" ? (
            <div className="flex items-center justify-between gap-2 text-destructive">
              <span className="truncate">
                {transcriptionError || "Não foi possível transcrever."}
              </span>
              {canTranscribe && onTranscribe ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  disabled={transcriptionAttempts >= MAX_TRANSCRIPTION_ATTEMPTS}
                  onClick={() => onTranscribe()}
                  className="h-6 shrink-0 gap-1 px-1.5 text-xs"
                >
                  <RotateCcw className="size-3" aria-hidden="true" />
                  Tentar novamente
                </Button>
              ) : null}
            </div>
          ) : canTranscribe && onTranscribe ? (
            <Button
              type="button"
              variant="ghost"
              size="xs"
              disabled={transcriptionAttempts >= MAX_TRANSCRIPTION_ATTEMPTS}
              onClick={() => onTranscribe()}
              className="h-6 gap-1 px-1.5 text-xs text-muted-foreground hover:text-foreground"
            >
              <FileText className="size-3" aria-hidden="true" />
              Transcrever
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
