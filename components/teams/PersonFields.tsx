"use client"

import { useId } from "react"
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/reui/field"
import { Input } from "@/components/reui/input"
import { maskPhone } from "@/lib/masks"
import type { PersonData, PersonDataErrors } from "@/lib/teams/team-registration"

type PersonFieldsProps = {
  value: PersonData
  errors: PersonDataErrors
  onChange: (value: PersonData) => void
  disabled?: boolean
  /** O próprio funcionário preenche com ajuda do navegador; o gestor não, para não vir o dado dele. */
  autoFill?: boolean
}

type PersonFieldConfig = {
  name: keyof PersonData
  label: string
  autoComplete: string
  placeholder?: string
  hint?: string
  type?: string
  inputMode?: React.HTMLAttributes<HTMLInputElement>["inputMode"]
}

const FIELDS: PersonFieldConfig[] = [
  { name: "name", label: "Nome completo", autoComplete: "name" },
  { name: "phone", label: "Telefone", autoComplete: "tel-national", placeholder: "(11) 90000-0000", type: "tel", inputMode: "tel" },
  {
    name: "email",
    label: "E-mail",
    autoComplete: "email",
    placeholder: "nome@exemplo.com",
    hint: "Será usado para entrar no sistema.",
    type: "email",
    inputMode: "email",
  },
]

export function PersonFields({ value, errors, onChange, disabled, autoFill }: PersonFieldsProps) {
  const baseId = useId()
  return (
    <FieldGroup className="gap-6">
      {FIELDS.map(({ name, label, hint, autoComplete, ...input }) => {
        const id = `${baseId}-${name}`
        const error = errors[name]
        const description = error ?? hint
        return (
          <Field key={name} className="gap-2" data-invalid={Boolean(error)} data-disabled={disabled}>
            <FieldLabel htmlFor={id}>{label}</FieldLabel>
            <Input
              {...input}
              id={id}
              name={name}
              value={name === "phone" ? maskPhone(value.phone) : value[name]}
              disabled={disabled}
              autoComplete={autoFill ? autoComplete : "off"}
              aria-invalid={Boolean(error)}
              aria-describedby={description ? `${id}-description` : undefined}
              onChange={(event) => onChange({ ...value, [name]: event.target.value })}
            />
            {error ? (
              <FieldError id={`${id}-description`}>{error}</FieldError>
            ) : (
              hint && <FieldDescription id={`${id}-description`}>{hint}</FieldDescription>
            )}
          </Field>
        )
      })}
    </FieldGroup>
  )
}

/** Leva o cursor ao primeiro campo com problema. */
export function focusFirstInvalidField(form: HTMLElement | null, errors: PersonDataErrors): void {
  const firstInvalid = FIELDS.find((field) => errors[field.name])
  if (firstInvalid) form?.querySelector<HTMLInputElement>(`input[name="${firstInvalid.name}"]`)?.focus()
}
