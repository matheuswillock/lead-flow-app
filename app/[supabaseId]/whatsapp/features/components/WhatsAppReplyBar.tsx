"use client"

import { X } from "lucide-react"
import { Button } from "@/components/reui/button"
import type { WhatsAppMessage } from "../context/WhatsAppStudioTypes"
import { getMessagePreview } from "./whatsAppMessageRules"

interface WhatsAppReplyBarProps {
  message: WhatsAppMessage
  senderLabel: string
  onCancel: () => void
}

export function WhatsAppReplyBar({ message, senderLabel, onCancel }: WhatsAppReplyBarProps) {
  return (
    <div className="mb-2 flex items-start gap-2 rounded-lg border-s-2 border-primary bg-muted/60 py-1.5 ps-3 pe-1">
      <div className="min-w-0 flex-1">
        <p className="truncate text-xs font-medium text-foreground">Respondendo a {senderLabel}</p>
        <p className="line-clamp-1 break-words text-xs text-muted-foreground">
          {getMessagePreview(message)}
        </p>
      </div>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-label="Cancelar resposta"
        onClick={onCancel}
        className="min-h-11 min-w-11 md:min-h-0 md:min-w-0"
      >
        <X aria-hidden="true" />
      </Button>
    </div>
  )
}
