import {
  slugifyLeadCustomFieldKey,
  type LeadCustomFieldDefinitionDTO,
  type LeadCustomFieldOption,
} from "@/lib/leadCustomFields/types"
import type { CustomFieldInput } from "../services/ITeamSettingsService"

type FieldType = CustomFieldInput["type"]

export const FIELD_TYPES: FieldType[] = ["text", "number", "date", "select", "multi_select", "boolean"]

export type CustomFieldDraft = {
  label: string
  type: FieldType
  options: LeadCustomFieldOption[]
  isRequired: boolean
  showOnPublicForm: boolean
}

const EMPTY_OPTION: LeadCustomFieldOption = { value: "", label: "" }

export function hasOptions(type: FieldType): boolean {
  return type === "select" || type === "multi_select"
}

export function toCustomFieldDraft(field?: LeadCustomFieldDefinitionDTO): CustomFieldDraft {
  return {
    label: field?.label ?? "",
    type: field?.type ?? "text",
    options: field?.options?.length ? field.options : [EMPTY_OPTION],
    isRequired: field?.isRequired ?? false,
    showOnPublicForm: field?.showOnPublicForm ?? false,
  }
}

export function validateCustomField(draft: CustomFieldDraft): { label?: string; options?: string } {
  const labels = draft.options.map((option) => option.label.trim()).filter(Boolean)
  return {
    ...(slugifyLeadCustomFieldKey(draft.label) ? {} : { label: "Informe o nome do campo." }),
    ...(hasOptions(draft.type) && labels.length === 0 ? { options: "Adicione ao menos uma opção." } : {}),
  }
}

/** Opção já gravada mantém o valor: os leads preenchidos guardam esse valor, não o texto da opção. */
export function toCustomFieldInput(draft: CustomFieldDraft, isNew: boolean): CustomFieldInput {
  return {
    label: draft.label.trim(),
    ...(isNew ? { key: slugifyLeadCustomFieldKey(draft.label) } : {}),
    type: draft.type,
    isRequired: draft.isRequired,
    showOnPublicForm: draft.showOnPublicForm,
    ...(hasOptions(draft.type)
      ? {
          options: draft.options
            .map(({ value, label }) => ({ value: value || slugifyLeadCustomFieldKey(label), label: label.trim() }))
            .filter((option) => option.value && option.label),
        }
      : {}),
  }
}
