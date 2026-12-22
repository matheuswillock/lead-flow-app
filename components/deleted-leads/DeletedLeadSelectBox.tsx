"use client"

import { Checkbox } from "@/components/reui/checkbox"

export type DeletedLeadSelectBoxProps = {
  checked: boolean | "indeterminate"
  disabled?: boolean
  /** Rótulo acessível: nome do lead ou "Selecionar todos da página". */
  label: string
  onToggle: () => void
}

/** Caixa de seleção com alvo de 44 px (toque no celular). Só aparece quando a tela pede seleção. */
export function DeletedLeadSelectBox({ checked, disabled = false, label, onToggle }: DeletedLeadSelectBoxProps) {
  return (
    <span className="inline-flex size-11 shrink-0 items-center justify-center has-disabled:cursor-not-allowed">
      <Checkbox
        checked={checked}
        disabled={disabled}
        aria-label={label}
        onCheckedChange={() => onToggle()}
      />
    </span>
  )
}
