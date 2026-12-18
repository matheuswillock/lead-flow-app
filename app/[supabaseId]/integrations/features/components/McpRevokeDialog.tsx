"use client"

import { Trash2 } from "lucide-react"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/reui/alert-dialog"
import { Button } from "@/components/reui/button"

type McpRevokeDialogProps = {
  clientName: string
  disabled: boolean
  revoking: boolean
  onConfirm: () => void
}

/** Revogação sempre confirmada: o assistente perde o acesso ao time na hora. */
export function McpRevokeDialog({ clientName, disabled, revoking, onConfirm }: McpRevokeDialogProps) {
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="text-muted-foreground transition-colors hover:text-destructive"
          disabled={disabled}
        >
          <Trash2 className="mr-1.5 size-4" />
          {revoking ? "Revogando..." : "Revogar acesso"}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Revogar acesso de {clientName}?</AlertDialogTitle>
          <AlertDialogDescription>
            O assistente perde o acesso ao time na hora. Você pode conectar de novo depois.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <AlertDialogAction
            onClick={onConfirm}
            disabled={revoking}
            className="bg-destructive text-white hover:bg-destructive/90"
          >
            Revogar acesso
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
