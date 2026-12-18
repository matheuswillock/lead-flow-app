"use client"

import { CheckCircle2, MoreHorizontal } from "lucide-react"
import { Button } from "@/components/reui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/reui/dropdown-menu"
import type { BackofficePaymentItem } from "../services/IBackofficePaymentsService"
import { canMarkPaymentPaidExternally } from "../utils/paymentActions"

interface PaymentRowActionsProps {
  payment: BackofficePaymentItem
  onMarkPaidExternally: (payment: BackofficePaymentItem) => void
}

/** Menu de linha da cobrança avulsa; sem ação disponível não renderiza nada. */
export function PaymentRowActions({ payment, onMarkPaidExternally }: PaymentRowActionsProps) {
  if (!canMarkPaymentPaidExternally(payment)) return null

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="sm" className="size-8 max-lg:size-11">
          <MoreHorizontal />
          <span className="sr-only">Ações da cobrança</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={() => onMarkPaidExternally(payment)}>
          <CheckCircle2 />
          Marcar como paga externamente
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
