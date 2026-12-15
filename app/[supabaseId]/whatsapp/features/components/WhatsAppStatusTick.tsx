import { Check, CheckCheck } from "lucide-react"
import { cn } from "@/lib/utils"
import type { WhatsAppMessageStatus } from "../context/WhatsAppStudioTypes"

export type WhatsAppDeliveryStatus = Extract<WhatsAppMessageStatus, "sent" | "delivered" | "read">

interface WhatsAppStatusTickProps {
  status: WhatsAppDeliveryStatus
  className?: string
}

const STATUS_META: Record<
  WhatsAppDeliveryStatus,
  { label: string; Icon: typeof Check; colorClass: string }
> = {
  sent: { label: "Mensagem enviada", Icon: Check, colorClass: "text-muted-foreground" },
  delivered: { label: "Mensagem entregue", Icon: CheckCheck, colorClass: "text-muted-foreground" },
  read: { label: "Mensagem lida", Icon: CheckCheck, colorClass: "text-info" },
}

export function WhatsAppStatusTick({ status, className }: WhatsAppStatusTickProps) {
  const { label, Icon, colorClass } = STATUS_META[status]
  return (
    <Icon
      role="img"
      aria-label={label}
      className={cn("size-3.5 shrink-0", colorClass, className)}
    />
  )
}
