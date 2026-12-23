"use client"

import { useEffect, useState } from "react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/reui/dialog"
import { Button } from "@/components/reui/button"
import FloatInput from "@/components/smoothui/float-input"

const MIN_PHONE_DIGITS = 10

interface CreateLeadFromConversationDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  defaultName: string
  defaultPhone: string
  onSubmit: (payload: { name: string; phone: string }) => Promise<boolean>
  isSubmitting: boolean
}

export function CreateLeadFromConversationDialog({
  open,
  onOpenChange,
  defaultName,
  defaultPhone,
  onSubmit,
  isSubmitting,
}: CreateLeadFromConversationDialogProps) {
  const [name, setName] = useState(defaultName)
  const [phone, setPhone] = useState(defaultPhone)
  const [hasAttemptedSubmit, setHasAttemptedSubmit] = useState(false)

  useEffect(() => {
    if (!open) return
    setName(defaultName)
    setPhone(defaultPhone)
    setHasAttemptedSubmit(false)
  }, [open, defaultName, defaultPhone])

  const phoneDigits = phone.replace(/\D/g, "")
  const isNameMissing = name.trim().length === 0
  const isPhoneInvalid = phoneDigits.length > 0 && phoneDigits.length < MIN_PHONE_DIGITS

  async function handleSubmit() {
    setHasAttemptedSubmit(true)
    if (isNameMissing || isPhoneInvalid || isSubmitting) return
    const saved = await onSubmit({ name: name.trim(), phone: phone.trim() })
    if (saved) onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="gap-5 sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Criar lead a partir da conversa</DialogTitle>
          <DialogDescription>
            O lead será criado no time e atrelado a esta conversa.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 pt-2">
          <FloatInput
            label="Nome do lead"
            value={name}
            onChange={setName}
            placeholder="Nome do contato"
          />
          {hasAttemptedSubmit && isNameMissing && (
            <p className="text-sm text-destructive">Informe o nome do lead.</p>
          )}

          <FloatInput
            label="Telefone (opcional)"
            value={phone}
            onChange={setPhone}
            placeholder="(11) 99999-9999"
          />
          {isPhoneInvalid && (
            <p className="text-sm text-destructive">Telefone deve ter pelo menos 10 dígitos.</p>
          )}
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            size="lg"
            onClick={() => onOpenChange(false)}
            disabled={isSubmitting}
            className="min-h-11 min-w-28"
          >
            Cancelar
          </Button>
          <Button
            type="button"
            size="lg"
            onClick={handleSubmit}
            disabled={isSubmitting}
            className="min-h-11 min-w-28"
          >
            {isSubmitting ? "Criando..." : "Criar"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
