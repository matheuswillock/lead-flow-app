"use client"

import { Wifi, WifiOff } from "lucide-react"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/reui/tooltip"
import { cn } from "@/lib/utils"

interface ConnectionStatusIconProps {
  isConnected: boolean
  phoneNumber: string | null
  className?: string
}

/** Estado da conexão só com ícone; o texto fica no tooltip e no `aria-label`. */
export function ConnectionStatusIcon({
  isConnected,
  phoneNumber,
  className,
}: ConnectionStatusIconProps) {
  const label = isConnected
    ? phoneNumber
      ? `Conectado: +${phoneNumber}`
      : "Conectado"
    : "Desconectado"

  return (
    <TooltipProvider delayDuration={150}>
      <Tooltip>
        <TooltipTrigger asChild>
          <span
            role="img"
            aria-label={label}
            tabIndex={0}
            className={cn(
              "inline-flex h-8 w-8 items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11",
              isConnected
                ? "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
                : "bg-muted text-muted-foreground",
              className,
            )}
          >
            {isConnected ? (
              <Wifi aria-hidden="true" className="h-4 w-4" />
            ) : (
              <WifiOff aria-hidden="true" className="h-4 w-4" />
            )}
          </span>
        </TooltipTrigger>
        <TooltipContent>{label}</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  )
}
