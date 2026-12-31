"use client"

import { useEffect, useState } from "react"
import {
  Calendar,
  Coffee,
  Headphones,
  LogOut,
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  RefreshCw,
} from "lucide-react"
import type { DialerAgentState } from "@/lib/dialer-provider/types"
import { Badge } from "@/components/reui/badge"
import { Button } from "@/components/reui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/reui/popover"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/reui/select"
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/reui/tooltip"
import { useDialerOperatorContext } from "../context/DialerOperatorContext"
import { DialerAudioDeviceSelector } from "./DialerAudioDeviceSelector"

const BAR_STYLES: Record<DialerAgentState, string> = {
  offline: "bg-muted text-foreground border-border",
  connecting: "bg-muted text-foreground border-border",
  idle: "bg-sky-100 text-sky-950 border-sky-200 dark:bg-sky-950/60 dark:text-sky-100 dark:border-sky-800",
  on_call: "bg-emerald-600 text-white border-emerald-700",
  acw: "bg-primary text-primary-foreground border-primary",
  work_break: "bg-amber-300 text-amber-950 border-amber-400 dark:bg-amber-500/90 dark:text-amber-950",
  manual: "bg-orange-600 text-white border-orange-700",
}

const STATE_LABELS: Record<DialerAgentState, string> = {
  offline: "Fora da campanha",
  connecting: "Conectando na campanha",
  idle: "Aguardando ligação",
  on_call: "Falando",
  acw: "Pós-atendimento",
  work_break: "Intervalo",
  manual: "Modo manual",
}

function formatHms(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds))
  const hours = Math.floor(safe / 3600)
  const mins = Math.floor((safe % 3600) / 60)
  const secs = safe % 60
  if (hours > 0) {
    return `${String(hours).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`
  }
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`
}

export function DialerOperatorStatusBar() {
  const {
    session,
    status,
    audioStatus,
    audioMuted,
    audioMessage,
    isSubmitting,
    keepManualModeOnFinish,
    workBreakIntervals,
    currentBreakMinutes,
    activeCallPhone,
    activeSubView,
    setActiveSubView,
    connectAudio,
    setAudioDevices,
    toggleMute,
    loginCampaign,
    logoutCampaign,
    toggleManualMode,
    hangupCall,
    enterWorkBreak,
    exitWorkBreak,
  } = useDialerOperatorContext()

  const [breakPopoverOpen, setBreakPopoverOpen] = useState(false)
  const [nowMs, setNowMs] = useState(() => Date.now())

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [])

  const currentState: DialerAgentState = status?.state ?? "offline"
  const campaigns = session?.campaigns ?? []
  const currentCampaign =
    campaigns.find((c) => c.id === status?.campaignId) ?? campaigns[0] ?? null
  const isLoggedIn = currentState !== "offline" && status?.campaignId !== null
  const audioReady = audioStatus === "registered" || audioStatus === "in_call"

  const startedMs = status?.startedAt ? new Date(status.startedAt).getTime() : nowMs
  const elapsedSec = Number.isNaN(startedMs) ? 0 : Math.max(0, (nowMs - startedMs) / 1000)
  const timerDisplay =
    currentState === "work_break" && currentBreakMinutes > 0
      ? (() => {
          const remaining = currentBreakMinutes * 60 - elapsedSec
          return `${remaining < 0 ? "-" : ""}${formatHms(Math.abs(remaining))}`
        })()
      : formatHms(elapsedSec)

  const stateTitle =
    currentState === "on_call" && activeCallPhone
      ? `Falando ${activeCallPhone}`
      : STATE_LABELS[currentState]

  return (
    <TooltipProvider>
      <div
        className={`flex flex-col gap-3 rounded-xl border px-4 py-3 transition-colors lg:flex-row lg:items-center lg:justify-between ${BAR_STYLES[currentState]}`}
      >
        <div className="flex flex-wrap items-center gap-2.5">
          {isLoggedIn &&
          (currentState === "idle" ||
            currentState === "manual" ||
            currentState === "on_call" ||
            currentState === "acw") ? (
            <Popover open={breakPopoverOpen} onOpenChange={setBreakPopoverOpen}>
              <PopoverTrigger asChild>
                <Button
                  type="button"
                  size="sm"
                  className="min-h-10 gap-2 bg-amber-400 text-amber-950 hover:bg-amber-300"
                  disabled={isSubmitting}
                >
                  <Coffee className="size-4" />
                  Intervalo
                </Button>
              </PopoverTrigger>
              <PopoverContent align="start" className="w-72 p-2">
                <div className="border-b border-border px-2 py-1.5 text-xs font-semibold text-foreground">
                  Selecionar intervalo
                </div>
                <div className="mt-1 flex flex-col gap-1">
                  {workBreakIntervals.length === 0 ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="justify-between"
                      onClick={() => {
                        setBreakPopoverOpen(false)
                        void enterWorkBreak(1, "Pausa padrão", 15)
                      }}
                    >
                      <span>Pausa padrão</span>
                      <span className="text-xs text-muted-foreground">15 min</span>
                    </Button>
                  ) : (
                    workBreakIntervals.map((item) => (
                      <Button
                        key={item.id}
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="justify-between"
                        onClick={() => {
                          setBreakPopoverOpen(false)
                          void enterWorkBreak(item.id, item.name, item.minutes)
                        }}
                      >
                        <span>{item.name}</span>
                        <span className="text-xs text-muted-foreground">
                          {item.minutes > 0 ? `${item.minutes} min` : ""}
                        </span>
                      </Button>
                    ))
                  )}
                </div>
              </PopoverContent>
            </Popover>
          ) : null}

          {currentState === "work_break" ? (
            <Button
              type="button"
              size="sm"
              variant="secondary"
              className="min-h-10 gap-2"
              disabled={isSubmitting}
              onClick={() => void exitWorkBreak()}
            >
              Sair do intervalo
            </Button>
          ) : null}

          {currentState === "on_call" ? (
            <Button
              type="button"
              size="sm"
              variant="destructive"
              className="min-h-10 gap-2"
              disabled={isSubmitting}
              onClick={() => void hangupCall()}
            >
              <PhoneOff className="size-4" />
              Desligar
            </Button>
          ) : null}

          <div className="flex items-center gap-2 px-1">
            <span className="text-base font-semibold tracking-tight">{stateTitle}</span>
            {currentState !== "offline" && (
              <span className="text-sm font-medium tabular-nums opacity-85">({timerDisplay})</span>
            )}
          </div>

          {keepManualModeOnFinish && (
            <Badge variant="secondary" className="bg-background/85 text-foreground">
              Somente manual (card do lead)
            </Badge>
          )}

          {isLoggedIn && session?.canSelectCampaign && campaigns.length > 0 ? (
            <Select
              value={currentCampaign ? String(currentCampaign.id) : ""}
              onValueChange={(value) => void loginCampaign(Number(value), "manual")}
              disabled={isSubmitting}
            >
              <SelectTrigger className="min-h-9 w-48 bg-background/90 text-foreground">
                <SelectValue placeholder="Campanha" />
              </SelectTrigger>
              <SelectContent>
                {campaigns.map((camp) => (
                  <SelectItem key={camp.id} value={String(camp.id)}>
                    {camp.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : currentCampaign && isLoggedIn ? (
            <span className="hidden text-xs opacity-80 sm:inline">· {currentCampaign.name}</span>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="rounded-lg bg-background/90 text-foreground">
            <DialerAudioDeviceSelector onDevicesChange={setAudioDevices} />
          </div>

          {!audioReady && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="min-h-10 gap-2"
              onClick={() => void connectAudio()}
              disabled={isSubmitting}
            >
              <RefreshCw className="size-4" />
              Conectar áudio
            </Button>
          )}

          {audioReady && (
            <Badge variant="secondary" className="min-h-10 gap-1.5 bg-background/90 text-foreground">
              <Headphones className="size-3.5 text-emerald-600" />
              Ramal pronto
            </Badge>
          )}

          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="secondary"
                size="icon"
                className="size-10"
                aria-label={audioMuted ? "Ativar microfone" : "Silenciar microfone"}
                onClick={toggleMute}
                disabled={currentState !== "on_call"}
              >
                {audioMuted ? <MicOff className="size-4" /> : <Mic className="size-4" />}
              </Button>
            </TooltipTrigger>
            <TooltipContent>
              {audioMuted ? "Ativar microfone" : "Silenciar microfone"}
            </TooltipContent>
          </Tooltip>

          {(currentState === "idle" || currentState === "manual") && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="min-h-10 gap-1.5"
              onClick={() => void toggleManualMode(currentState !== "manual")}
              disabled={isSubmitting}
            >
              <Phone className="size-4" />
              {currentState === "manual" ? "Sair do manual" : "Modo manual"}
            </Button>
          )}

          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant={activeSubView === "schedules" ? "default" : "secondary"}
                size="icon"
                className="size-10"
                aria-label="Meus agendamentos"
                onClick={() =>
                  setActiveSubView(activeSubView === "schedules" ? "auto" : "schedules")
                }
              >
                <Calendar className="size-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Meus agendamentos</TooltipContent>
          </Tooltip>

          {isLoggedIn && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="min-h-10 gap-1.5"
              onClick={() => void logoutCampaign()}
              disabled={isSubmitting}
            >
              <LogOut className="size-4" />
              Sair
            </Button>
          )}
        </div>
      </div>

      {audioMessage && (
        <p className="text-xs text-muted-foreground" role="status">
          {audioMessage}
        </p>
      )}
    </TooltipProvider>
  )
}
