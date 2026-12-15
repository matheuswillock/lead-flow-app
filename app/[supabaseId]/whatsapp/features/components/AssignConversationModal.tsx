"use client"

import { useEffect, useState } from "react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import SmoothButton from "@/components/smoothui/smooth-button"
import type {
  WhatsAppConversation,
  WhatsAppTeamOperatorOption,
} from "../context/WhatsAppStudioTypes"
import type { AssignConversationPayload } from "../services/IWhatsAppStudioService"

interface AssignConversationModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  conversation: WhatsAppConversation | null
  isPrivilegedRole: boolean
  operators: WhatsAppTeamOperatorOption[]
  onAssign: (payload: AssignConversationPayload) => Promise<void>
}

export function AssignConversationModal({
  open,
  onOpenChange,
  conversation,
  isPrivilegedRole,
  operators,
  onAssign,
}: AssignConversationModalProps) {
  const [sdrProfileId, setSdrProfileId] = useState<string>("")
  const [closerProfileId, setCloserProfileId] = useState<string>("")
  const [isSaving, setIsSaving] = useState(false)

  useEffect(() => {
    if (!open || !conversation) return
    setSdrProfileId(conversation.sdrProfileId ?? "")
    setCloserProfileId(conversation.closerProfileId ?? "")
  }, [open, conversation])

  if (!conversation) return null

  const sdrOptions = operators.filter((op) => op.functions.includes("SDR"))
  const closerOptions = operators.filter((op) => op.functions.includes("CLOSER"))
  const isUnowned = !conversation.sdrProfileId && !conversation.closerProfileId

  const handleSave = async () => {
    setIsSaving(true)
    try {
      if (!isPrivilegedRole) {
        await onAssign({})
      } else {
        await onAssign({
          sdrProfileId: sdrProfileId || null,
          closerProfileId: closerProfileId || null,
        })
      }
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Atribuir conversa</DialogTitle>
          <DialogDescription>
            {isPrivilegedRole
              ? "Defina o SDR e/ou Closer responsáveis por esta conversa no time."
              : "Operadores podem assumir conversas sem dono para si mesmos."}
          </DialogDescription>
        </DialogHeader>

        {isPrivilegedRole ? (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="assign-sdr-select" className="text-sm font-medium">
                SDR responsável
              </label>
              <select
                id="assign-sdr-select"
                value={sdrProfileId}
                onChange={(event) => setSdrProfileId(event.target.value)}
                className="min-h-11 w-full rounded-md border bg-background px-3 text-sm"
              >
                <option value="">Sem SDR</option>
                {sdrOptions.map((op) => (
                  <option key={op.profileId} value={op.profileId}>
                    {op.fullName || op.email}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="assign-closer-select" className="text-sm font-medium">
                Closer responsável
              </label>
              <select
                id="assign-closer-select"
                value={closerProfileId}
                onChange={(event) => setCloserProfileId(event.target.value)}
                className="min-h-11 w-full rounded-md border bg-background px-3 text-sm"
              >
                <option value="">Sem Closer</option>
                {closerOptions.map((op) => (
                  <option key={op.profileId} value={op.profileId}>
                    {op.fullName || op.email}
                  </option>
                ))}
              </select>
            </div>

            {sdrOptions.length === 0 || closerOptions.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                {sdrOptions.length === 0 ? "Nenhum membro com a função SDR. " : null}
                {closerOptions.length === 0 ? "Nenhum membro com a função Closer. " : null}
                Defina as funções em Gerenciar Usuários para liberar a atribuição.
              </p>
            ) : null}

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
                className="min-h-11"
              >
                Cancelar
              </Button>
              <SmoothButton
                type="button"
                disabled={isSaving}
                onClick={() => void handleSave()}
                className="min-h-11"
              >
                {isSaving ? "Salvando..." : "Salvar atribuição"}
              </SmoothButton>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {isUnowned ? (
              <SmoothButton
                type="button"
                disabled={isSaving}
                onClick={() => void handleSave()}
                className="min-h-11 w-full"
              >
                {isSaving ? "Assumindo..." : "Assumir conversa para mim"}
              </SmoothButton>
            ) : (
              <p className="text-sm text-muted-foreground">
                Esta conversa já possui responsável atribuído. Apenas Manager ou Master podem
                transferir a atribuição.
              </p>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
