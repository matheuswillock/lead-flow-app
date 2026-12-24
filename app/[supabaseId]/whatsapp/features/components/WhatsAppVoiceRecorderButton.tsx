"use client"

import { AlertCircle, ChevronDown, Loader2, Mic } from "lucide-react"
import { Button } from "@/components/reui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/reui/dropdown-menu"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/reui/tooltip"
import { cn } from "@/lib/utils"
import type { AudioInputDeviceOption, MicrophonePermissionState } from "../hooks/audioInputDevices"
import type { VoiceRecorderStatus } from "../hooks/voiceRecorderState"

// Mesmo alvo de toque do clipe do composer.
const COARSE_TARGET = "[@media(pointer:coarse)]:min-h-11 [@media(pointer:coarse)]:min-w-11"

interface WhatsAppVoiceRecorderButtonProps {
  disabled: boolean
  status: VoiceRecorderStatus
  devices: AudioInputDeviceOption[]
  selectedDeviceId: string
  permissionState: MicrophonePermissionState
  isRequestingPermission: boolean
  onSelectDevice: (deviceId: string) => void
  onRequestPermission: () => void
  onOpenDeviceMenu?: () => void
  onStart: () => void
}

export function WhatsAppVoiceRecorderButton({
  disabled,
  status,
  devices,
  selectedDeviceId,
  permissionState,
  isRequestingPermission,
  onSelectDevice,
  onRequestPermission,
  onOpenDeviceMenu,
  onStart,
}: WhatsAppVoiceRecorderButtonProps) {
  const isBusy = status === "requesting" || status === "processing" || status === "sending"
  const activeMicLabel =
    devices.find((device) => device.deviceId === selectedDeviceId)?.label ?? "Microfone padrão"
  const hasRealDevices = devices.some((device) => device.hasRealDeviceId)
  const needsPermissionPrompt =
    permissionState === "prompt" || (permissionState === "unknown" && !hasRealDevices)

  const permissionBadge =
    permissionState === "granted"
      ? { label: "Liberado", className: "text-emerald-600 dark:text-emerald-400" }
      : permissionState === "denied"
        ? { label: "Bloqueado", className: "text-destructive" }
        : { label: "Não liberado", className: "text-muted-foreground" }

  return (
    <div className="inline-flex items-center">
      <TooltipProvider delayDuration={200}>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              size="icon-sm"
              variant="ghost"
              aria-label="Gravar áudio"
              disabled={disabled || isBusy}
              onClick={onStart}
              className={cn("rounded-full text-muted-foreground", COARSE_TARGET)}
            >
              {isBusy ? (
                <Loader2 aria-hidden="true" className="animate-spin motion-reduce:animate-none" />
              ) : (
                <Mic aria-hidden="true" />
              )}
            </Button>
          </TooltipTrigger>
          <TooltipContent>Gravar áudio ({activeMicLabel})</TooltipContent>
        </Tooltip>
      </TooltipProvider>

      <DropdownMenu onOpenChange={(open) => { if (open) onOpenDeviceMenu?.() }}>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            size="icon-xs"
            variant="ghost"
            aria-label="Selecionar microfone"
            disabled={disabled || isBusy}
            className={cn(
              "-ml-0.5 rounded-full text-muted-foreground hover:text-foreground",
              "[@media(pointer:coarse)]:min-h-11 [@media(pointer:coarse)]:min-w-8",
            )}
          >
            <ChevronDown aria-hidden="true" className="size-3.5" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="start"
          side="top"
          className="w-auto min-w-72 max-w-[min(28rem,calc(100vw-2rem))]"
        >
          <DropdownMenuLabel className="flex items-center justify-between gap-2">
            <span>Microfone</span>
            <span className={cn("text-[11px] font-medium", permissionBadge.className)}>
              {permissionBadge.label}
            </span>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />

          {needsPermissionPrompt ? (
            <>
              <DropdownMenuItem
                disabled={isRequestingPermission}
                onSelect={(event) => {
                  event.preventDefault()
                  onRequestPermission()
                }}
                className="gap-2 text-primary focus:text-primary"
              >
                {isRequestingPermission ? (
                  <Loader2 aria-hidden="true" className="size-4 shrink-0 animate-spin" />
                ) : (
                  <Mic aria-hidden="true" className="size-4 shrink-0" />
                )}
                <span>Permitir acesso ao microfone</span>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
            </>
          ) : permissionState === "denied" ? (
            <>
              <div className="flex items-start gap-2 px-2 py-1.5 text-xs text-destructive">
                <AlertCircle aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
                <span>
                  Microfone bloqueado no navegador. Libere a permissão nas configurações do site.
                </span>
              </div>
              <DropdownMenuSeparator />
            </>
          ) : null}

          <DropdownMenuRadioGroup value={selectedDeviceId} onValueChange={onSelectDevice}>
            {devices.map((device) => (
              <DropdownMenuRadioItem
                key={device.deviceId}
                value={device.deviceId}
                className="items-start py-2"
              >
                <span className="whitespace-normal break-words leading-snug">{device.label}</span>
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}
