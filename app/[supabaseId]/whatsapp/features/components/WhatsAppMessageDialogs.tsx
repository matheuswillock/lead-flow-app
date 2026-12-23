"use client"

import { useEffect, useState } from "react"
import { Loader2 } from "lucide-react"
import { Button } from "@/components/reui/button"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/reui/alert-dialog"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/reui/dialog"
import { Textarea } from "@/components/reui/textarea"
import type { WhatsAppMessage } from "../context/WhatsAppStudioTypes"
import { EDIT_WINDOW_HINT, formatMessageDateTime } from "./whatsAppMessageRules"

const MAX_LENGTH = 4096

interface EditMessageDialogProps {
  message: WhatsAppMessage | null
  onClose: () => void
  onSave: (messageId: string, content: string) => Promise<boolean>
}

export function EditMessageDialog({ message, onClose, onSave }: EditMessageDialogProps) {
  const [value, setValue] = useState("")
  const [isSaving, setIsSaving] = useState(false)

  useEffect(() => {
    setValue(message?.content ?? "")
    setIsSaving(false)
  }, [message?.id, message?.content])

  const trimmed = value.trim()
  const canSave = Boolean(message) && trimmed.length > 0 && trimmed !== (message?.content ?? "")

  const handleSave = async () => {
    if (!message || !canSave) return
    setIsSaving(true)
    const saved = await onSave(message.id, trimmed)
    setIsSaving(false)
    if (saved) onClose()
  }

  return (
    <Dialog open={Boolean(message)} onOpenChange={(open) => !open && !isSaving && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Editar mensagem</DialogTitle>
          <DialogDescription>{EDIT_WINDOW_HINT}.</DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(event) => {
            event.preventDefault()
            void handleSave()
          }}
          className="flex flex-col gap-2"
        >
          <Textarea
            aria-label="Texto da mensagem"
            value={value}
            onChange={(event) => setValue(event.target.value)}
            disabled={isSaving}
            maxLength={MAX_LENGTH}
            rows={4}
            className="min-h-24 resize-none"
          />
          <p className="self-end text-xs text-muted-foreground tabular-nums">
            {value.length}/{MAX_LENGTH}
          </p>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={isSaving}>
              Cancelar
            </Button>
            <Button type="submit" disabled={!canSave || isSaving} className="min-h-11 gap-2">
              {isSaving ? <Loader2 aria-hidden="true" className="size-4 animate-spin" /> : null}
              Salvar
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

interface DeleteMessageDialogProps {
  message: WhatsAppMessage | null
  onClose: () => void
  onConfirm: (messageId: string) => Promise<boolean>
}

export function DeleteMessageDialog({ message, onClose, onConfirm }: DeleteMessageDialogProps) {
  const [isDeleting, setIsDeleting] = useState(false)

  const handleConfirm = async () => {
    if (!message) return
    setIsDeleting(true)
    const deleted = await onConfirm(message.id)
    setIsDeleting(false)
    if (deleted) onClose()
  }

  return (
    <AlertDialog open={Boolean(message)} onOpenChange={(open) => !open && !isDeleting && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Apagar esta mensagem para todos?</AlertDialogTitle>
          <AlertDialogDescription>
            A mensagem será apagada no WhatsApp dos destinatários. Essa ação não pode ser desfeita.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isDeleting}>Cancelar</AlertDialogCancel>
          <AlertDialogAction
            disabled={isDeleting}
            onClick={(event) => {
              event.preventDefault()
              void handleConfirm()
            }}
            className="min-h-11 gap-2 bg-destructive text-white hover:bg-destructive/90"
          >
            {isDeleting ? <Loader2 aria-hidden="true" className="size-4 animate-spin" /> : null}
            Apagar
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

interface MessageDetailsDialogProps {
  message: WhatsAppMessage | null
  senderLabel: string | null
  onClose: () => void
}

export function MessageDetailsDialog({ message, senderLabel, onClose }: MessageDetailsDialogProps) {
  const rows: Array<[string, string]> = message
    ? [
        ["Remetente", senderLabel ?? (message.direction === "outbound" ? "Não identificado" : "Contato")],
        ["Enviada em", formatMessageDateTime(message.timestamp)],
        ["Entregue em", formatMessageDateTime(message.deliveredAt)],
        ["Lida em", formatMessageDateTime(message.readAt)],
        ["Editada em", formatMessageDateTime(message.editedAt)],
        ["Apagada em", formatMessageDateTime(message.deletedAt)],
      ]
    : []

  return (
    <Dialog open={Boolean(message)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Dados da mensagem</DialogTitle>
          <DialogDescription>Somente leitura.</DialogDescription>
        </DialogHeader>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
          {rows.map(([label, value]) => (
            <div key={label} className="contents">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="tabular-nums text-foreground">{value}</dd>
            </div>
          ))}
        </dl>
      </DialogContent>
    </Dialog>
  )
}
