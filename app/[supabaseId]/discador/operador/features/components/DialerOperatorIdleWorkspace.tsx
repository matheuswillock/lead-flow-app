"use client"

import { useState } from "react"
import { Activity, Phone } from "lucide-react"
import { Button } from "@/components/reui/button"
import { Field, FieldGroup, FieldLabel } from "@/components/reui/field"
import { Input } from "@/components/reui/input"
import { useDialerOperatorContext } from "../context/DialerOperatorContext"

const KEYPAD_DIGITS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "*", "0", "#"] as const

export function DialerOperatorIdleWorkspace() {
  const { status, isSubmitting, eventLogs, dialPhone, sendDtmf } = useDialerOperatorContext()
  const [manualPhone, setManualPhone] = useState("")

  const isInCall = status?.state === "on_call"

  const handleDigitClick = (digit: string) => {
    if (isInCall) {
      sendDtmf(digit)
      return
    }
    setManualPhone((prev) => `${prev}${digit}`)
  }

  const handleDial = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!manualPhone.trim()) return
    await dialPhone(manualPhone)
  }

  return (
    <div className="grid gap-6 divide-y divide-border lg:grid-cols-12 lg:gap-0 lg:divide-x lg:divide-y-0">
      <section className="flex flex-col gap-4 pb-6 lg:col-span-5 lg:pr-8 lg:pb-0">
        <div className="flex items-center gap-2">
          <Phone className="size-4 text-primary" />
          <h2 className="text-base font-semibold">Teclado manual</h2>
        </div>

        <form onSubmit={handleDial} className="flex flex-col gap-4">
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="dialer-manual-phone">Número com DDD</FieldLabel>
              <Input
                id="dialer-manual-phone"
                value={manualPhone}
                onChange={(e) => setManualPhone(e.target.value)}
                placeholder="11999998888"
                className="min-h-11"
              />
            </Field>
          </FieldGroup>

          <div className="grid grid-cols-3 gap-2">
            {KEYPAD_DIGITS.map((digit) => (
              <Button
                key={digit}
                type="button"
                variant="outline"
                className="min-h-11 text-base font-semibold"
                onClick={() => handleDigitClick(digit)}
              >
                {digit}
              </Button>
            ))}
          </div>

          <Button
            type="submit"
            className="min-h-11"
            disabled={isSubmitting || manualPhone.replace(/\D/g, "").length < 8}
          >
            Ligar manualmente
          </Button>
        </form>
      </section>

      <section className="flex flex-col gap-4 pt-6 lg:col-span-7 lg:pl-8 lg:pt-0">
        <div className="flex items-center gap-2">
          <Activity className="size-4 text-primary" />
          <h2 className="text-base font-semibold">Eventos recentes</h2>
        </div>

        {eventLogs.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Nenhum evento registrado nesta sessão ainda. Conecte o ramal para acompanhar o status em tempo real.
          </p>
        ) : (
          <ul className="flex flex-col gap-2 text-xs">
            {eventLogs.map((item) => (
              <li
                key={item.id}
                className="flex items-center justify-between border-b border-border/60 pb-2 last:border-b-0"
              >
                <span className="font-medium text-foreground">{item.label}</span>
                <span className="text-muted-foreground">
                  {new Date(item.occurredAt).toLocaleTimeString("pt-BR")}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
