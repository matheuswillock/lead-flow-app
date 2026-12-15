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
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import SmoothButton from "@/components/smoothui/smooth-button"
import type {
  TeamMemberOption,
} from "../context/WhatsAppStudioFilterTypes"
import type { ConversationListItem } from "../context/WhatsAppStudioFilterTypes"
import type { AssignConversationPayload } from "../services/IWhatsAppStudioService"
import { PersonAvatar } from "./ConversationFilters"

const NO_ASSIGNEE = "none"

interface AssignConversationModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  conversation: ConversationListItem | null
  isPrivilegedRole: boolean
  members: TeamMemberOption[]
  onAssign: (payload: AssignConversationPayload) => Promise<void>
}

function memberLabel(member: TeamMemberOption): string {
  return member.fullName || member.email
}

function AssigneeItem({ member }: { member: TeamMemberOption }) {
  return (
    <span className="flex items-center gap-2">
      <PersonAvatar name={memberLabel(member)} imageUrl={member.profileIconUrl} />
      <span>{memberLabel(member)}</span>
    </span>
  )
}

interface AssigneeSelectProps {
  id: string
  label: string
  placeholder: string
  value: string | null
  options: TeamMemberOption[]
  onChange: (profileId: string | null) => void
  disabled?: boolean
}

function AssigneeSelect({ id, label, placeholder, value, options, onChange, disabled }: AssigneeSelectProps) {
  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Select
        value={value ?? NO_ASSIGNEE}
        onValueChange={(next) => onChange(next === NO_ASSIGNEE ? null : next)}
        disabled={disabled}
      >
        <SelectTrigger id={id} className="min-h-11 w-full">
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent position="popper">
          <SelectItem value={NO_ASSIGNEE}>Sem atribuição</SelectItem>
          {options.map((member) => (
            <SelectItem key={member.profileId} value={member.profileId}>
              <AssigneeItem member={member} />
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  )
}

export function AssignConversationModal({
  open,
  onOpenChange,
  conversation,
  isPrivilegedRole,
  members,
  onAssign,
}: AssignConversationModalProps) {
  const [responsibleId, setResponsibleId] = useState<string | null>(null)
  const [sdrProfileId, setSdrProfileId] = useState<string | null>(null)
  const [closerProfileId, setCloserProfileId] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)

  useEffect(() => {
    if (!open || !conversation) return
    setResponsibleId(conversation.responsible?.id ?? null)
    setSdrProfileId(conversation.sdrProfileId ?? null)
    setCloserProfileId(conversation.closerProfileId ?? null)
  }, [open, conversation])

  if (!conversation) return null

  const sdrOptions = members.filter((member) => member.functions.includes("SDR"))
  const closerOptions = members.filter((member) => member.functions.includes("CLOSER"))
  const isUnowned = !conversation.responsible && !conversation.sdrProfileId && !conversation.closerProfileId

  const initial = {
    responsible: conversation.responsible?.id ?? null,
    sdr: conversation.sdrProfileId ?? null,
    closer: conversation.closerProfileId ?? null,
  }
  const hasChanges =
    responsibleId !== initial.responsible ||
    sdrProfileId !== initial.sdr ||
    closerProfileId !== initial.closer

  // Escolher um responsável que tem SDR ou CLOSER preenche o slot correspondente; o usuário pode trocar depois.
  const handleResponsibleChange = (profileId: string | null) => {
    setResponsibleId(profileId)
    const member = members.find((item) => item.profileId === profileId)
    if (!member) return
    if (member.functions.includes("SDR")) setSdrProfileId(member.profileId)
    if (member.functions.includes("CLOSER")) setCloserProfileId(member.profileId)
  }

  const handleSave = async () => {
    setIsSaving(true)
    try {
      if (!isPrivilegedRole) {
        await onAssign({})
      } else {
        await onAssign({
          responsibleProfileId: responsibleId,
          sdrProfileId,
          closerProfileId,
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
              ? "Defina o responsável e os papéis SDR e Closer desta conversa."
              : "Operadores podem assumir conversas sem dono para si mesmos."}
          </DialogDescription>
        </DialogHeader>

        {isPrivilegedRole ? (
          <div className="space-y-4">
            <AssigneeSelect
              id="assign-responsible-select"
              label="Responsável"
              placeholder="Sem atribuição"
              value={responsibleId}
              options={members}
              onChange={handleResponsibleChange}
            />
            <AssigneeSelect
              id="assign-sdr-select"
              label="SDR"
              placeholder="Sem SDR"
              value={sdrProfileId}
              options={sdrOptions}
              onChange={setSdrProfileId}
            />
            <AssigneeSelect
              id="assign-closer-select"
              label="Closer"
              placeholder="Sem Closer"
              value={closerProfileId}
              options={closerOptions}
              onChange={setCloserProfileId}
            />

            {sdrOptions.length === 0 || closerOptions.length === 0 ? (
              <FieldDescription>
                {sdrOptions.length === 0 ? "Nenhum membro com a função SDR. " : null}
                {closerOptions.length === 0 ? "Nenhum membro com a função Closer. " : null}
                Defina as funções em Gerenciar Usuários para liberar a atribuição.
              </FieldDescription>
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
                disabled={isSaving || !hasChanges}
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
