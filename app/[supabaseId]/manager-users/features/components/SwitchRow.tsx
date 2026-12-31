"use client"

import { useId } from "react"
import { Switch } from "@/components/reui/switch"
import { cn } from "@/lib/utils"

type SwitchRowProps = {
  label: string
  description: string
  checked: boolean
  disabled?: boolean
  onToggle: () => void
}

/** A borda na cor principal deixa claro que dá para ligar, mesmo com o botão desligado. */
export function SwitchRow({ label, description, checked, disabled, onToggle }: SwitchRowProps) {
  const id = useId()
  return (
    <label htmlFor={id} className={cn("flex min-h-11 items-center justify-between gap-4 py-2", !disabled && "cursor-pointer")}>
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="text-sm font-medium">{label}</span>
        <span id={`${id}-description`} className="text-sm text-muted-foreground">
          {description}
        </span>
      </span>
      <Switch
        id={id}
        aria-label={label}
        aria-describedby={`${id}-description`}
        checked={checked}
        disabled={disabled}
        onCheckedChange={onToggle}
        className="border-primary"
      />
    </label>
  )
}
