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

export type RestoreDeletedLeadDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  leadName: string
  pending: boolean
  onConfirm: () => void
  onCloseAutoFocus?: (event: Event) => void
}

/** Confirmação simples antes de devolver o lead ao funil. */
export function RestoreDeletedLeadDialog({ open, onOpenChange, leadName, pending, onConfirm, onCloseAutoFocus }: RestoreDeletedLeadDialogProps) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent onCloseAutoFocus={onCloseAutoFocus}>
        <AlertDialogHeader>
          <AlertDialogTitle>Restaurar {leadName}?</AlertDialogTitle>
          <AlertDialogDescription>
            O lead volta ao funil do time e sai da lixeira.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Cancelar</AlertDialogCancel>
          <Button type="button" disabled={pending} aria-busy={pending} onClick={onConfirm}>
            <RotateCcw data-icon="inline-start" aria-hidden="true" />
            Restaurar
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
