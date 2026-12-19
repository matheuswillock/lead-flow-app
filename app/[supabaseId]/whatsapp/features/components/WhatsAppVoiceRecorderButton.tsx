"use client"

import { Loader2, Mic, Square, Trash2 } from "lucide-react"
import { Button } from "@/components/reui/button"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/reui/tooltip"
import { cn } from "@/lib/utils"
import { useVoiceRecorder } from "../hooks/useVoiceRecorder"
import { formatRecordingTime } from "../hooks/voiceRecorderState"

// Mesmo alvo de toque do clipe do composer.
const COARSE_TARGET = "[@media(pointer:coarse)]:min-h-11 [@media(pointer:coarse)]:min-w-11"

interface WhatsAppVoiceRecorderButtonProps {
  disabled: boolean
  onRecorded: (file: File) => void
}

export function WhatsAppVoiceRecorderButton({ disabled, onRecorded }: WhatsAppVoiceRecorderButtonProps) {
  const { status, elapsedMs, start, stop, cancel } = useVoiceRecorder({ onRecorded })
  const isRecording = status === "recording"
  const isBusy = status === "requesting" || status === "processing"
  const label = isRecording ? "Parar gravação" : "Gravar áudio"

  return (
    <div className="flex items-center gap-1">
      <TooltipProvider delayDuration={200}>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              size="icon-sm"
              variant={isRecording ? "destructive" : "ghost"}
              aria-label={label}
              aria-pressed={isRecording}
              disabled={isBusy || (disabled && !isRecording)}
              onClick={() => (isRecording ? stop() : void start())}
              className={cn("relative rounded-full", !isRecording && "text-muted-foreground", COARSE_TARGET)}
            >
              {isRecording ? (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 animate-ping rounded-full ring-2 ring-destructive/40 motion-reduce:animate-none motion-reduce:ring-0"
                />
              ) : null}
              {isBusy ? (
                <Loader2 aria-hidden="true" className="animate-spin motion-reduce:animate-none" />
              ) : isRecording ? (
                <Square aria-hidden="true" className="size-3 fill-current" />
              ) : (
                <Mic aria-hidden="true" />
              )}
            </Button>
          </TooltipTrigger>
          <TooltipContent>{label}</TooltipContent>
        </Tooltip>
      </TooltipProvider>

      <span className="sr-only" aria-live="polite">
        {isRecording ? "Gravando áudio" : ""}
      </span>

      {isRecording ? (
        <>
          <span role="timer" className="min-w-9 text-xs font-medium tabular-nums text-destructive">
            {formatRecordingTime(elapsedMs)}
          </span>
          <Button
            type="button"
            size="icon-sm"
            variant="ghost"
            aria-label="Descartar gravação"
            onClick={cancel}
            className={cn("rounded-full text-muted-foreground", COARSE_TARGET)}
          >
            <Trash2 aria-hidden="true" />
          </Button>
        </>
      ) : null}
    </div>
  )
}
