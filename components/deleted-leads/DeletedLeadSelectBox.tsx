"use client"

import * as CheckboxPrimitive from "@radix-ui/react-checkbox"
import { Check } from "lucide-react"

export type DeletedLeadSelectBoxProps = {
  checked: boolean | "indeterminate"
  disabled?: boolean
  /** Rótulo acessível: nome do lead ou "Selecionar todos da página". */
  label: string
  onToggle: () => void
}

/**
 * Caixa de seleção com alvo de 44 px (toque no celular): o próprio role=checkbox mede 44x44 e a
 * caixa visível de 16 px fica no centro. Foco, desabilitado e indeterminado são mostrados na caixa.
 * Só aparece quando a tela pede seleção.
 */
export function DeletedLeadSelectBox({ checked, disabled = false, label, onToggle }: DeletedLeadSelectBoxProps) {
  return (
    <CheckboxPrimitive.Root
      checked={checked}
      disabled={disabled}
      aria-label={label}
      onCheckedChange={() => onToggle()}
      className="group inline-flex size-11 shrink-0 items-center justify-center focus-visible:outline-none disabled:cursor-not-allowed"
    >
      <span className="flex size-4 shrink-0 items-center justify-center rounded-sm border border-primary text-current shadow group-focus-visible:ring-1 group-focus-visible:ring-ring group-disabled:opacity-50 group-data-[state=checked]:bg-primary group-data-[state=checked]:text-primary-foreground">
        <CheckboxPrimitive.Indicator className="flex items-center justify-center text-current">
          <Check className="size-4" />
        </CheckboxPrimitive.Indicator>
      </span>
    </CheckboxPrimitive.Root>
  )
}
