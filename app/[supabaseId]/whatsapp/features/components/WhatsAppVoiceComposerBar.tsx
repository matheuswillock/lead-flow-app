"use client"

import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react"
import { ArrowUp, Loader2, Mic, Pause, Play, Trash2 } from "lucide-react"
import { Button } from "@/components/reui/button"
import { cn } from "@/lib/utils"
import { waveformBars } from "./WhatsAppAudioBubble"
import type { RecordedAudioPreview } from "../hooks/useVoiceRecorder"
import { formatRecordingTime, type VoiceRecorderStatus } from "../hooks/voiceRecorderState"

const SEEK_STEP_SECONDS = 5
const COARSE_TARGET = "[@media(pointer:coarse)]:min-h-11 [@media(pointer:coarse)]:min-w-11"

interface WhatsAppVoiceComposerBarProps {
  status: VoiceRecorderStatus
  elapsedMs: number
  liveBars: number[]
  preview: RecordedAudioPreview | null
  onDiscard: () => void
  onPauseToPreview: () => void
  onSendDirect: () => void
  onSendPreview: () => void
  onReRecord: () => void
}

export function WhatsAppVoiceComposerBar({
  status,
  elapsedMs,
  liveBars,
  preview,
  onDiscard,
  onPauseToPreview,
  onSendDirect,
  onSendPreview,
  onReRecord,
}: WhatsAppVoiceComposerBarProps) {
  const audioRef = useRef<HTMLAudioElement>(null)
  const [isPlaying, setIsPlaying] = useState(false)
  const [currentSeconds, setCurrentSeconds] = useState(0)
  const [durationSeconds, setDurationSeconds] = useState<number | null>(null)

  const previewBars = useMemo(
    () => (preview ? waveformBars(preview.seed) : []),
    [preview],
  )

  useEffect(() => {
    setIsPlaying(false)
    setCurrentSeconds(0)
    setDurationSeconds(preview ? preview.durationMs / 1000 : null)
  }, [preview])

  const effectiveDuration = durationSeconds ?? (preview ? preview.durationMs / 1000 : 0)
  const progress = effectiveDuration > 0 ? Math.min(1, currentSeconds / effectiveDuration) : 0

  const togglePreviewPlayback = () => {
    const audio = audioRef.current
    if (!audio) return
    if (!audio.paused) {
      audio.pause()
      return
    }
    void audio.play().catch(() => setIsPlaying(false))
  }

  const seekToSeconds = (seconds: number) => {
    const audio = audioRef.current
    if (!audio || !effectiveDuration) return
    const clamped = Math.max(0, Math.min(effectiveDuration, seconds))
    audio.currentTime = clamped
    setCurrentSeconds(clamped)
  }

  const handleWavePointer = (event: PointerEvent<HTMLDivElement>) => {
    if (!effectiveDuration) return
    const rect = event.currentTarget.getBoundingClientRect()
    if (rect.width <= 0) return
    seekToSeconds(((event.clientX - rect.left) / rect.width) * effectiveDuration)
  }

  const handleWaveKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "ArrowRight") seekToSeconds(currentSeconds + SEEK_STEP_SECONDS)
    if (event.key === "ArrowLeft") seekToSeconds(currentSeconds - SEEK_STEP_SECONDS)
  }

  const isRecording = status === "recording" || status === "processing"
  const isSending = status === "sending" || status === "processing"

  return (
    <div
      role="region"
      aria-label={isRecording ? "Gravando mensagem de áudio" : "Prévia da mensagem de áudio"}
      className="flex min-h-14 items-center justify-between gap-2 rounded-2xl border bg-card px-3 py-2 shadow-xs"
    >
      <Button
        type="button"
        size="icon-sm"
        variant="ghost"
        aria-label="Descartar áudio"
        disabled={isSending}
        onClick={onDiscard}
        className={cn("shrink-0 rounded-full text-muted-foreground hover:text-destructive", COARSE_TARGET)}
      >
        <Trash2 aria-hidden="true" className="size-4" />
      </Button>

      {isRecording ? (
        <div className="flex min-w-0 flex-1 items-center justify-end gap-3">
          <div className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className="size-2.5 shrink-0 animate-pulse rounded-full bg-destructive motion-reduce:animate-none"
            />
            <span role="timer" className="min-w-10 text-xs font-medium tabular-nums text-foreground">
              {formatRecordingTime(elapsedMs)}
            </span>
          </div>

          <div
            aria-hidden="true"
            className="flex h-8 min-w-0 max-w-56 flex-1 items-center justify-between"
          >
            {liveBars.map((height, index) => (
              <span
                key={index}
                className="w-0.5 rounded-full bg-foreground/25 transition-[height] duration-150 motion-reduce:transition-none"
                style={{ height: `${Math.round(height * 100)}%` }}
              />
            ))}
          </div>

          <Button
            type="button"
            size="icon-sm"
            variant="ghost"
            aria-label="Pausar gravação para ouvir prévia"
            disabled={status === "processing"}
            onClick={onPauseToPreview}
            className={cn("shrink-0 rounded-full text-destructive hover:bg-destructive/10", COARSE_TARGET)}
          >
            {status === "processing" ? (
              <Loader2 aria-hidden="true" className="size-4 animate-spin motion-reduce:animate-none" />
            ) : (
              <Pause aria-hidden="true" className="size-4" />
            )}
          </Button>
        </div>
      ) : preview ? (
        <div className="ml-auto flex min-w-0 max-w-sm flex-1 items-center gap-2.5 rounded-full bg-muted/60 px-2.5 py-1">
          <audio
            ref={audioRef}
            preload="metadata"
            src={preview.url || undefined}
            onLoadedMetadata={(event) => {
              const dur = event.currentTarget.duration
              if (Number.isFinite(dur) && dur > 0) setDurationSeconds(dur)
            }}
            onTimeUpdate={(event) => setCurrentSeconds(event.currentTarget.currentTime)}
            onPlay={() => setIsPlaying(true)}
            onPause={() => setIsPlaying(false)}
            onEnded={() => {
              setIsPlaying(false)
              setCurrentSeconds(0)
            }}
          />

          <Button
            type="button"
            size="icon-sm"
            variant="ghost"
            aria-label={isPlaying ? "Pausar prévia" : "Ouvir prévia"}
            disabled={isSending}
            onClick={togglePreviewPlayback}
            className={cn("size-8 shrink-0 rounded-full text-foreground", COARSE_TARGET)}
          >
            {isPlaying ? (
              <Pause aria-hidden="true" className="size-4 fill-current" />
            ) : (
              <Play aria-hidden="true" className="size-4 fill-current" />
            )}
          </Button>

          <div
            role="slider"
            tabIndex={0}
            aria-label="Posição da prévia do áudio"
            aria-valuemin={0}
            aria-valuemax={Math.round(effectiveDuration)}
            aria-valuenow={Math.round(currentSeconds)}
            onClick={handleWavePointer}
            onKeyDown={handleWaveKey}
            className="flex h-8 min-w-0 flex-1 cursor-pointer items-center justify-between rounded-md outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            {previewBars.map((height, index) => {
              const filled = (index + 0.5) / previewBars.length <= progress
              return (
                <span
                  key={index}
                  aria-hidden="true"
                  className={cn(
                    "w-0.5 rounded-full transition-colors duration-150 motion-reduce:transition-none",
                    filled ? "bg-primary" : "bg-foreground/25",
                  )}
                  style={{ height: `${Math.round(height * 100)}%` }}
                />
              )
            })}
          </div>

          <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">
            {formatRecordingTime((isPlaying || currentSeconds > 0 ? currentSeconds : effectiveDuration) * 1000)}
          </span>

          <Button
            type="button"
            size="icon-sm"
            variant="ghost"
            aria-label="Gravar novamente"
            disabled={isSending}
            onClick={onReRecord}
            className={cn("size-8 shrink-0 rounded-full text-destructive hover:bg-destructive/10", COARSE_TARGET)}
          >
            <Mic aria-hidden="true" className="size-4" />
          </Button>
        </div>
      ) : null}

      <Button
        type="button"
        size="icon-sm"
        aria-label="Enviar áudio"
        disabled={isSending}
        onClick={isRecording ? onSendDirect : onSendPreview}
        className={cn("size-9 shrink-0 rounded-full bg-primary text-primary-foreground hover:bg-primary/90", COARSE_TARGET)}
      >
        {isSending ? (
          <Loader2 aria-hidden="true" className="size-4 animate-spin motion-reduce:animate-none" />
        ) : (
          <ArrowUp aria-hidden="true" className="size-4" />
        )}
      </Button>
    </div>
  )
}
