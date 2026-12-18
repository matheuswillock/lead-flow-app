"use client"

import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/reui/tooltip"
import { cn } from "@/lib/utils"
import { useIsReadOnlyAccess } from "./useIsReadOnlyAccess"

export const READ_ONLY_ACTION_TOOLTIP =
  "Conta em modo somente leitura. Regularize o pagamento para criar ou editar registros."

type GuardedChildProps = {
  disabled?: boolean
  tabIndex?: number
  className?: string
  "aria-disabled"?: boolean
}

type ReadOnlyActionGuardProps = React.HTMLAttributes<HTMLElement> & {
  children: React.ReactElement<GuardedChildProps>
  /** Sobrescreve a leitura do contexto (útil em testes ou componentes isolados). */
  isReadOnly?: boolean
  reason?: string
  className?: string
}

/**
 * Mantém botões de escrita visíveis porém desabilitados quando a conta está em `read_only`,
 * exibindo explicação ao passar o cursor ou focar via teclado.
 */
export const ReadOnlyActionGuard = React.forwardRef<HTMLElement, ReadOnlyActionGuardProps>(
  function ReadOnlyActionGuard(
    { children, isReadOnly, reason = READ_ONLY_ACTION_TOOLTIP, className, ...props },
    ref,
  ) {
    const contextReadOnly = useIsReadOnlyAccess()
    const readOnly = isReadOnly ?? contextReadOnly

    if (!readOnly) {
      return (
        <Slot ref={ref} {...props}>
          {children}
        </Slot>
      )
    }

    const guardedChild = React.cloneElement(children, {
      disabled: true,
      "aria-disabled": true,
      tabIndex: -1,
      className: cn(children.props.className, "pointer-events-none"),
    })

    return (
      <TooltipProvider delayDuration={0}>
        <Tooltip>
          <TooltipTrigger asChild>
            <span
              tabIndex={0}
              // `aria-label` só é anunciado em elemento com papel; sem o grupo o foco chegava mudo ao leitor de tela.
              role="group"
              data-testid="read-only-action-guard"
              aria-label={reason}
              className={cn("inline-flex cursor-not-allowed items-center", className)}
            >
              {guardedChild}
            </span>
          </TooltipTrigger>
          <TooltipContent side="top" className="max-w-xs text-pretty">
            {reason}
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>
    )
  },
)
