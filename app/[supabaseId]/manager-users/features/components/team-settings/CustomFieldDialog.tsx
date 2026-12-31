"use client"

import { useId, useState } from "react"
import { Plus, Trash2 } from "lucide-react"
import { Button } from "@/components/reui/button"
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/reui/field"
import { Input } from "@/components/reui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/reui/select"
import {
  LEAD_CUSTOM_FIELD_TYPE_LABELS,
  type LeadCustomFieldDefinitionDTO,
  type LeadCustomFieldOption,
} from "@/lib/leadCustomFields/types"
import { useTeamActions } from "../../context/useTeamSettings"
import {
  FIELD_TYPES,
  hasOptions,
  toCustomFieldDraft,
  toCustomFieldInput,
  validateCustomField,
  type CustomFieldDraft,
} from "../../utils/customFieldDraft"
import { DialogPrimaryButton, DialogSecondaryButton, DirectoryDialog } from "../DirectoryDialog"
import { SwitchRow } from "../SwitchRow"

type CustomFieldDialogProps = {
  teamId: string
  /** Ausente ao criar. */
  field?: LeadCustomFieldDefinitionDTO
  newFieldPosition: number
  onClose: () => void
  onSaved: () => Promise<void>
}

export function CustomFieldDialog({ teamId, field, newFieldPosition, onClose, onSaved }: CustomFieldDialogProps) {
  const id = useId()
  const { isBusy, run } = useTeamActions(teamId)
  const [draft, setDraft] = useState(() => toCustomFieldDraft(field))
  const [errors, setErrors] = useState<ReturnType<typeof validateCustomField>>({})
  const change = (next: Partial<CustomFieldDraft>) => setDraft((current) => ({ ...current, ...next }))

  const save = async () => {
    const found = validateCustomField(draft)
    setErrors(found)
    if (Object.keys(found).length > 0) return
    const input = toCustomFieldInput(draft, !field)
    const response = await run(
      (service, session) =>
        field
          ? service.updateCustomField(session, field.id, input)
          : service.createCustomField(session, { ...input, displayOrder: newFieldPosition }),
      field ? "Campo atualizado." : "Campo criado."
    )
    if (!response?.ok) return
    onClose()
    await onSaved()
  }

  return (
    <DirectoryDialog
      title={field ? "Editar campo" : "Novo campo"}
      onClose={onClose}
      isBusy={isBusy}
      footer={
        <>
          <DialogSecondaryButton onClick={onClose} disabled={isBusy}>
            Cancelar
          </DialogSecondaryButton>
          <DialogPrimaryButton onClick={() => void save()} disabled={isBusy}>
            {isBusy ? "Salvando…" : "Salvar campo"}
          </DialogPrimaryButton>
        </>
      }
    >
      <Field className="gap-2" data-invalid={Boolean(errors.label)}>
        <FieldLabel htmlFor={`${id}-label`}>Nome do campo</FieldLabel>
        <Input
          id={`${id}-label`}
          autoComplete="off"
          placeholder="Ex.: Operadora atual"
          aria-invalid={Boolean(errors.label)}
          value={draft.label}
          onChange={(event) => change({ label: event.target.value })}
        />
        {errors.label && <FieldError>{errors.label}</FieldError>}
      </Field>
      <Field className="gap-2">
        <FieldLabel htmlFor={`${id}-type`}>Tipo</FieldLabel>
        <Select value={draft.type} disabled={Boolean(field)} onValueChange={(type) => change({ type: type as CustomFieldDraft["type"] })}>
          <SelectTrigger id={`${id}-type`}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {FIELD_TYPES.map((type) => (
              <SelectItem key={type} value={type} className="max-lg:min-h-11">
                {LEAD_CUSTOM_FIELD_TYPE_LABELS[type]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {field && <FieldDescription>O tipo não muda depois que o campo é criado.</FieldDescription>}
      </Field>
      {hasOptions(draft.type) && (
        <OptionsFields options={draft.options} error={errors.options} onChange={(options) => change({ options })} />
      )}
      <div className="flex flex-col">
        <SwitchRow
          label="Obrigatório"
          description="O lead só é salvo com este campo preenchido."
          checked={draft.isRequired}
          onToggle={() => change({ isRequired: !draft.isRequired })}
        />
        <SwitchRow
          label="Exibir no formulário público"
          description="Quem preenche o formulário de captação também vê este campo."
          checked={draft.showOnPublicForm}
          onToggle={() => change({ showOnPublicForm: !draft.showOnPublicForm })}
        />
      </div>
    </DirectoryDialog>
  )
}

type OptionsFieldsProps = {
  options: LeadCustomFieldOption[]
  error?: string
  onChange: (options: LeadCustomFieldOption[]) => void
}

function OptionsFields({ options, error, onChange }: OptionsFieldsProps) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-sm font-medium">Opções</legend>
      {options.map((option, index) => (
        <div key={index} className="flex gap-2">
          <Input
            aria-label={`Opção ${index + 1}`}
            aria-invalid={Boolean(error)}
            value={option.label}
            onChange={(event) =>
              onChange(options.map((item, position) => (position === index ? { ...item, label: event.target.value } : item)))
            }
          />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={`Remover a opção ${index + 1}`}
            disabled={options.length === 1}
            onClick={() => onChange(options.filter((_, position) => position !== index))}
          >
            <Trash2 />
          </Button>
        </div>
      ))}
      {error && <FieldError>{error}</FieldError>}
      <Button type="button" variant="outline" className="self-start" onClick={() => onChange([...options, { value: "", label: "" }])}>
        <Plus data-icon="inline-start" />
        Adicionar opção
      </Button>
    </fieldset>
  )
}
