"use client"

// Origem: ReUI c-alert-dialog-12 (Billing warning), estilo radix-nova, usando os primitivos
// radix-nova isolados em components/reui (o ui/alert-dialog e ui/button do app não são tocados).
// Diferenças do original: abertura controlada, textos em pt-BR, ícone lucide e a ação como Link.

import Link from "next/link"
import { BellIcon } from "lucide-react"
import { Badge } from "@/components/reui/badge"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogMedia,
  AlertDialogTitle,
} from "@/components/reui/alert-dialog"

type BillingWarningDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  untilLabel: string
  isLastDay: boolean
  paymentHref: string
}

export function BillingWarningDialog({ open, onOpenChange, untilLabel, isLastDay, paymentHref }: BillingWarningDialogProps) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className="gap-0 p-0 sm:max-w-sm">
        <div className="mx-auto flex flex-col items-center justify-center gap-2 p-8">
          <AlertDialogMedia className="bg-destructive/10 text-destructive dark:bg-destructive/20 size-12 rounded-full">
            <BellIcon className="size-6" />
          </AlertDialogMedia>
          <AlertDialogTitle className="text-center">
            {isLastDay ? "Último dia de acesso completo" : "Assinatura vencida"}
          </AlertDialogTitle>
          <Badge variant="destructive-light" className="text-destructive font-normal">
            {isLastDay ? "Acesso até hoje" : `Acesso completo até ${untilLabel}`}
          </Badge>
        </div>

        <div className="bg-muted/60 flex flex-col items-center justify-center gap-5 rounded-b-2xl p-6">
          <AlertDialogDescription className="text-muted-foreground text-center">
            {isLastDay
              ? "Depois de hoje a conta passa para somente leitura. Atualize o pagamento para manter o acesso."
              : "Renove a assinatura para não entrar em modo somente leitura."}
          </AlertDialogDescription>
          <AlertDialogFooter className="-mx-6 -mb-6 gap-4 self-stretch rounded-b-2xl p-6">
            <AlertDialogCancel className="max-lg:min-h-11">Lembrar depois</AlertDialogCancel>
            <AlertDialogAction asChild className="max-lg:min-h-11">
              <Link href={paymentHref}>Atualizar pagamento</Link>
            </AlertDialogAction>
          </AlertDialogFooter>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  )
}
