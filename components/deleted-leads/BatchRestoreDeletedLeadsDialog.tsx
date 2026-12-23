"use client"

import { RotateCcw } from "lucide-react"
import { Button } from "@/components/reui/button"
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/reui/alert-dialog"

export type BatchRestoreDeletedLeadsDialogProps = {
  /** Rótulo do botão e do título, ex.: "Restaurar 3 leads". */
  label: string
  /** Frase com o destino certo da página (funil do cliente ou do estúdio). */
  description: string
  busy: boolean
  onOpenChange: (open: boolean) => void
  onConfirm: () => void
  onCloseAutoFocus?: (event: Event) => void
}

/** Confirmação da restauração em lote. Enquanto aberto, o painel não aparece (um overlay por vez). */
export function BatchRestoreDeletedLeadsDialog({
  label,
  description,
  busy,
  onOpenChange,
  onConfirm,
  onCloseAutoFocus,
}: BatchRestoreDeletedLeadsDialogProps) {
  return (
    <AlertDialog open onOpenChange={onOpenChange}>
      <AlertDialogContent onCloseAutoFocus={onCloseAutoFocus}>
        <AlertDialogHeader>
          <AlertDialogTitle>{label}?</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <Button type="button" disabled={busy} aria-busy={busy} onClick={onConfirm}>
            <RotateCcw data-icon="inline-start" aria-hidden="true" />
            {label}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
