"use client"

import type { ReactNode } from "react"
import { CheckIcon, CircleDotIcon, ClipboardListIcon, CreditCardIcon, UserRoundIcon, type LucideIcon } from "lucide-react"

import { Badge } from "@/components/reui/badge"
import {
  Stepper,
  StepperContent,
  StepperIndicator,
  StepperItem,
  StepperNav,
  StepperPanel,
  StepperSeparator,
  StepperTitle,
  StepperTrigger,
} from "@/components/reui/stepper"

const ICON_BY_LABEL: Record<string, LucideIcon> = {
  resumo: ClipboardListIcon,
  plano: ClipboardListIcon,
  pagamento: CreditCardIcon,
  "seus dados": UserRoundIcon,
}

function iconForLabel(label: string): LucideIcon {
  return ICON_BY_LABEL[label.trim().toLowerCase()] ?? CircleDotIcon
}

/**
 * Stepper das fases do checkout (reui `c-stepper-7`). Só mostra o progresso: o avanço é feito
 * pelos botões de Continuar e Voltar, então os passos não são clicáveis. Só o conteúdo da fase
 * atual é montado.
 */
export function CheckoutStepper({
  labels,
  currentIndex,
  children,
}: {
  labels: readonly string[]
  currentIndex: number
  children: ReactNode
}) {
  return (
    <Stepper
      value={currentIndex + 1}
      indicators={{ completed: <CheckIcon className="size-3.5" aria-hidden /> }}
      className="w-full space-y-8"
    >
      <StepperNav aria-label="Etapas do checkout" className="mx-auto flex w-full max-w-xl gap-3">
        {labels.map((label, index) => {
          const Icon = iconForLabel(label)
          return (
            <StepperItem key={label} step={index + 1} className="relative flex-1 items-start justify-center">
              <StepperTrigger
                tabIndex={-1}
                className="pointer-events-none flex grow flex-col items-center justify-center gap-2.5"
              >
                <StepperIndicator className="size-8 border-2 data-[state=completed]:bg-success data-[state=completed]:text-white data-[state=inactive]:border-border data-[state=inactive]:bg-transparent data-[state=inactive]:text-muted-foreground">
                  <Icon className="size-4" aria-hidden />
                </StepperIndicator>
                <div className="flex flex-col items-center gap-1 text-center">
                  <div className="text-[11px] font-semibold uppercase text-foreground/70">
                    Etapa {index + 1}
                  </div>
                  <StepperTitle className="text-center text-base font-semibold group-data-[state=inactive]/step:text-foreground/70">
                    {label}
                  </StepperTitle>
                  <div>
                    <Badge
                      size="sm"
                      variant="outline"
                      className="hidden border-primary/40 bg-primary/10 text-[11px] text-foreground group-data-[state=active]/step:inline-flex"
                    >
                      Em andamento
                    </Badge>
                    <Badge
                      size="sm"
                      variant="outline"
                      className="hidden border-success/40 bg-success/10 text-[11px] text-foreground group-data-[state=completed]/step:inline-flex"
                    >
                      Concluída
                    </Badge>
                    <Badge
                      size="sm"
                      variant="secondary"
                      className="hidden text-[11px] text-foreground/70 group-data-[state=inactive]/step:inline-flex"
                    >
                      Pendente
                    </Badge>
                  </div>
                </div>
              </StepperTrigger>
              {labels.length > index + 1 && (
                <StepperSeparator className="absolute inset-x-auto start-[calc(50%+1.25rem)] top-4 m-0 bg-border group-data-[orientation=horizontal]/stepper-nav:w-[calc(100%-1.75rem)] group-data-[orientation=horizontal]/stepper-nav:flex-none group-data-[state=completed]/step:bg-success" />
              )}
            </StepperItem>
          )
        })}
      </StepperNav>

      <StepperPanel>
        {labels.map((label, index) => (
          <StepperContent key={label} value={index + 1}>
            {index === currentIndex ? children : null}
          </StepperContent>
        ))}
      </StepperPanel>
    </Stepper>
  )
}
