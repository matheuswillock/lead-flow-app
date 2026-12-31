"use client"

import { useEffect, useId, useState } from "react"
import { Trash2 } from "lucide-react"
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
import { Input } from "@/components/reui/input"
import { Label } from "@/components/reui/label"

export type PurgeDeletedLeadDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  leadName: string
  leadCode: string | null
  pending: boolean
  /** Mensagem de erro da última tentativa (errorMessages da API). */
  error: string | null
  /** Pausa de exclusões ativa: o botão fica indisponível e o aviso mostra a liberação. */
  pausedUntilLabel: string | null
  onConfirm: (confirmLeadCode: string) => void
  onCloseAutoFocus?: (event: Event) => void
}

/** Exclusão definitiva: só libera quando o código digitado é igual ao código do lead. Um lead por vez. */
export function PurgeDeletedLeadDialog({
  open,
  onOpenChange,
  leadName,
  leadCode,
  pending,
  error,
  pausedUntilLabel,
  onConfirm,
  onCloseAutoFocus,
}: PurgeDeletedLeadDialogProps) {
  const inputId = useId()
  const [typedCode, setTypedCode] = useState("")

  useEffect(() => {
    if (!open) setTypedCode("")
  }, [open])

  const codeMatches = leadCode !== null && typedCode.trim() === leadCode
  const canConfirm = codeMatches && !pending && pausedUntilLabel === null

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent onCloseAutoFocus={onCloseAutoFocus}>
        <AlertDialogHeader>
          <AlertDialogTitle>Excluir {leadName} definitivamente?</AlertDialogTitle>
          <AlertDialogDescription>
            Esta ação não tem volta. Nem o suporte do Corretor Studio consegue recuperar este lead depois.
          </AlertDialogDescription>
        </AlertDialogHeader>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor={inputId} className="leading-snug">
            Digite o código do lead{leadCode ? ` (${leadCode})` : ""} para confirmar
          </Label>
          <Input
            id={inputId}
            autoComplete="off"
            value={typedCode}
            disabled={pending || pausedUntilLabel !== null}
            aria-invalid={typedCode.length > 0 && !codeMatches ? true : undefined}
            onChange={(event) => setTypedCode(event.target.value)}
          />
          {pausedUntilLabel ? (
            <p className="text-sm text-muted-foreground" role="status">
              Exclusões pausadas até {pausedUntilLabel}.
            </p>
          ) : null}
          {error ? (
            <p className="text-sm text-semantic-danger" role="alert">
              {error}
            </p>
          ) : null}
        </div>

        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Cancelar</AlertDialogCancel>
          <Button
            type="button"
            variant="destructive"
            disabled={!canConfirm}
            aria-busy={pending}
            onClick={() => onConfirm(typedCode.trim())}
          >
            <Trash2 data-icon="inline-start" aria-hidden="true" />
            Excluir definitivamente
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
