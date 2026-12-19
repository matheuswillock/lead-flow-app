"use client"

import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react"
import { Pause, Play } from "lucide-react"
import { Button } from "@/components/reui/button"
import { cn } from "@/lib/utils"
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
  className?: string
}

export function WhatsAppAudioBubble({ src, seed, tone, label, className }: WhatsAppAudioBubbleProps) {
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

  return (
    <div
      data-slot="audio-bubble"
      className={cn("flex w-72 max-w-full items-center gap-3 rounded-xl border px-3 py-2", surface, className)}
    >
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
  )
}
