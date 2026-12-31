"use client"

import { useId } from "react"
import { Trash2 } from "lucide-react"
import { Button } from "@/components/reui/button"
import { Field, FieldLabel } from "@/components/reui/field"
import { Input } from "@/components/reui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/reui/select"
import { MAX_CONFIRMATION_LENGTH, STATUS_OPTIONS, type CombinedRuleDraft } from "../../utils/teamStatusRules"
import { SwitchRow } from "../SwitchRow"

function StatusSelect({ label, value, onChange }: { label: string; value: string; onChange: (status: string) => void }) {
  const id = useId()
  return (
    <Field className="gap-2">
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id={id}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {STATUS_OPTIONS.map((status) => (
            <SelectItem key={status.value} value={status.value} className="max-lg:min-h-11">
              {status.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  )
}

type CombinedRuleFieldsProps = {
  position: number
  rule: CombinedRuleDraft
  onChange: (rule: CombinedRuleDraft) => void
  onRemove: () => void
}

export function CombinedRuleFields({ position, rule, onChange, onRemove }: CombinedRuleFieldsProps) {
  const messageId = useId()
  return (
    <li className="flex flex-col gap-3 py-4">
      <div className="flex items-center justify-between gap-3">
        <h4 className="text-sm font-medium">Regra {position}</h4>
        <Button type="button" variant="ghost" size="icon" aria-label={`Remover a regra ${position}`} onClick={onRemove}>
          <Trash2 />
        </Button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <StatusSelect label="Para mover para" value={rule.targetStatus} onChange={(targetStatus) => onChange({ ...rule, targetStatus })} />
        <StatusSelect
          label="O lead precisa estar em"
          value={rule.requiredStatus}
          onChange={(requiredStatus) => onChange({ ...rule, requiredStatus })}
        />
      </div>
      <SwitchRow
        label="Regra ativa"
        description="Desligada, a regra fica guardada e não é aplicada."
        checked={rule.isEnabled}
        onToggle={() => onChange({ ...rule, isEnabled: !rule.isEnabled })}
      />
      <SwitchRow
        label="Exigir confirmação"
        description="Mostra uma mensagem antes de mover o lead."
        checked={rule.requireConfirmation}
        onToggle={() =>
          onChange({
            ...rule,
            requireConfirmation: !rule.requireConfirmation,
            confirmationMessage: rule.requireConfirmation ? "" : rule.confirmationMessage,
          })
        }
      />
      {rule.requireConfirmation && (
        <Field className="gap-2">
          <FieldLabel htmlFor={messageId}>Mensagem de confirmação</FieldLabel>
          <Input
            id={messageId}
            maxLength={MAX_CONFIRMATION_LENGTH}
            placeholder="Ex.: O contrato já foi assinado?"
            value={rule.confirmationMessage}
            onChange={(event) => onChange({ ...rule, confirmationMessage: event.target.value })}
          />
        </Field>
      )}
    </li>
  )
}
