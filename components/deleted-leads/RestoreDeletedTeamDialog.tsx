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

export type RestoreDeletedTeamDialogProps = {
  teamName?: string | null
  pending: boolean
  onOpenChange: (open: boolean) => void
  onConfirm: () => void
  onCloseAutoFocus?: (event: Event) => void
}

/** Restaura o time excluído. Os leads continuam na lixeira até serem restaurados; a cobrança do cliente é recalculada. */
export function RestoreDeletedTeamDialog({ teamName, pending, onOpenChange, onConfirm, onCloseAutoFocus }: RestoreDeletedTeamDialogProps) {
  return (
    <AlertDialog open onOpenChange={onOpenChange}>
      <AlertDialogContent onCloseAutoFocus={onCloseAutoFocus}>
        <AlertDialogHeader>
          <AlertDialogTitle>Restaurar {teamName ?? "este time"}?</AlertDialogTitle>
          <AlertDialogDescription>
            O time volta a funcionar. Os leads continuam na lixeira até serem restaurados. A cobrança do cliente é
            recalculada.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Cancelar</AlertDialogCancel>
          <Button type="button" disabled={pending} aria-busy={pending} onClick={onConfirm}>
            <RotateCcw data-icon="inline-start" aria-hidden="true" />
            Restaurar time
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
