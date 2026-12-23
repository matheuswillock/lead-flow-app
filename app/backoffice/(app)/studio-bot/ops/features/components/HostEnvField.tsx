"use client"

import { useState } from "react"
import { Eye, EyeOff } from "lucide-react"
import ButtonCopy from "@/components/smoothui/button-copy"
import { toast } from "@/components/smoothui/toast"
import { Button } from "@/components/reui/button"
import { Field, FieldDescription, FieldLabel } from "@/components/reui/field"
import { Input } from "@/components/reui/input"
import { cn } from "@/lib/utils"

type HostEnvFieldProps = {
  id: string
  label: string
  value: string
  isSecret: boolean
  isSet?: boolean
  placeholder?: string
  description?: string
  onChange: (value: string) => void
  className?: string
}

export function HostEnvField({
  id,
  label,
  value,
  isSecret,
  isSet,
  placeholder,
  description,
  onChange,
  className,
}: HostEnvFieldProps) {
  const [visible, setVisible] = useState(false)
  const handleCopy = async () => {
    if (!value.trim()) {
      toast.error(
        isSet
          ? "Valor ainda não carregado no formulário. Exporte e importe, ou digite o secret."
          : "Campo vazio"
      )
      return
    }
    try {
      await navigator.clipboard.writeText(value)
      toast.success("Copiado")
    } catch (error) {
      toast.error("Não foi possível copiar")
      throw error
    }
  }

  return (
    <Field className={className}>
      <FieldLabel htmlFor={id}>
        {label}
        {isSecret ? " (secret)" : ""}
      </FieldLabel>
      {description ? <FieldDescription>{description}</FieldDescription> : null}
      <div className="relative">
        <Input
          id={id}
          type={isSecret && !visible ? "password" : "text"}
          value={value}
          placeholder={placeholder ?? (isSet ? "•••• (já definido)" : undefined)}
          autoComplete="off"
          spellCheck={false}
          className={cn("pr-20 font-mono text-xs", !isSecret && "pr-10")}
          onChange={(e) => onChange(e.target.value)}
        />
        <div className="absolute top-0 right-0 flex h-full items-center">
          {isSecret ? (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={visible ? "Ocultar valor" : "Mostrar valor"}
              onClick={() => setVisible((prev) => !prev)}
            >
              {visible ? <EyeOff data-icon="inline-start" /> : <Eye data-icon="inline-start" />}
            </Button>
          ) : null}
          <ButtonCopy size="compact" label="Copiar valor" onCopy={handleCopy} />
        </div>
      </div>
    </Field>
  )
}
