"use client"

import { ChevronDown, Loader2, Mic } from "lucide-react"
import { Button } from "@/components/reui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/reui/dropdown-menu"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/reui/tooltip"
import { cn } from "@/lib/utils"
import type { AudioInputDeviceOption } from "../hooks/audioInputDevices"
import type { VoiceRecorderStatus } from "../hooks/voiceRecorderState"

// Mesmo alvo de toque do clipe do composer.
const COARSE_TARGET = "[@media(pointer:coarse)]:min-h-11 [@media(pointer:coarse)]:min-w-11"

interface WhatsAppVoiceRecorderButtonProps {
  disabled: boolean
  status: VoiceRecorderStatus
  devices: AudioInputDeviceOption[]
  selectedDeviceId: string
  onSelectDevice: (deviceId: string) => void
  onOpenDeviceMenu?: () => void
  onStart: () => void
}

export function WhatsAppVoiceRecorderButton({
  disabled,
  status,
  devices,
  selectedDeviceId,
  onSelectDevice,
  onOpenDeviceMenu,
  onStart,
}: WhatsAppVoiceRecorderButtonProps) {
  const isBusy = status === "requesting" || status === "processing" || status === "sending"
  const activeMicLabel =
    devices.find((device) => device.deviceId === selectedDeviceId)?.label ?? "Microfone padrão"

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
        <DropdownMenuContent align="start" side="top" className="w-64">
          <DropdownMenuLabel>Microfone</DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuRadioGroup value={selectedDeviceId} onValueChange={onSelectDevice}>
            {devices.map((device) => (
              <DropdownMenuRadioItem key={device.deviceId} value={device.deviceId}>
                <span className="truncate">{device.label}</span>
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}
