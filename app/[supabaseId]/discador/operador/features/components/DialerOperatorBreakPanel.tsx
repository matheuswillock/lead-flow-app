"use client"

import { useEffect, useState } from "react"
import { Coffee, LogOut } from "lucide-react"
import { Button } from "@/components/reui/button"
import { useDialerOperatorContext } from "../context/DialerOperatorContext"

function formatTimer(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds))
  const hours = Math.floor(safe / 3600)
  const mins = Math.floor((safe % 3600) / 60)
  const secs = safe % 60
  if (hours > 0) {
    return `${String(hours).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`
  }
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`
}

export function DialerOperatorBreakPanel() {
  const { status, currentBreakName, currentBreakMinutes, isSubmitting, exitWorkBreak } =
    useDialerOperatorContext()
  const [nowMs, setNowMs] = useState(() => Date.now())

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [])

  const startedMs = status?.startedAt ? new Date(status.startedAt).getTime() : nowMs
  const elapsedSec = Number.isNaN(startedMs) ? 0 : Math.max(0, (nowMs - startedMs) / 1000)
  const hasLimit = currentBreakMinutes > 0
  const remainingSec = hasLimit ? currentBreakMinutes * 60 - elapsedSec : elapsedSec
  const isOverdue = hasLimit && remainingSec < 0

  return (
    <div className="flex min-h-[420px] items-center justify-center py-8">
      <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 text-center shadow-sm">
        <div className="flex items-center justify-center gap-2 border-b border-border pb-4">
          <Coffee className="size-4 text-amber-500" />
          <h2 className="text-base font-semibold">Retorno automático</h2>
        </div>

        <div className="py-6">
          <p className="text-xs text-muted-foreground">
            {currentBreakName ?? "Intervalo"}
            {hasLimit ? ` · ${currentBreakMinutes} min` : ""}
          </p>
          <div
            className={`my-4 text-6xl font-semibold tracking-tight tabular-nums ${
              isOverdue ? "text-destructive" : "text-foreground"
            }`}
          >
            {isOverdue ? "-" : ""}
            {formatTimer(Math.abs(remainingSec))}
          </div>
          <Button
            type="button"
            variant="destructive"
            className="min-h-12 w-full gap-2"
            disabled={isSubmitting}
            onClick={() => void exitWorkBreak()}
          >
            <LogOut className="size-4" />
            Sair do Intervalo
          </Button>
        </div>
      </div>
    </div>
  )
}
