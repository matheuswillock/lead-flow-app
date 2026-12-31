"use client"

import { useState } from "react"
import { Delete, Phone } from "lucide-react"
import { Button } from "@/components/reui/button"
import { Input } from "@/components/reui/input"
import { useDialerOperatorContext } from "../context/DialerOperatorContext"

const KEYPAD_DIGITS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "*", "0", "#"] as const

export function DialerOperatorManualKeypad() {
  const { isSubmitting, dialPhone } = useDialerOperatorContext()
  const [phone, setPhone] = useState("")

  const handleDial = async (e: React.FormEvent) => {
    e.preventDefault()
    if (phone.replace(/\D/g, "").length < 8) return
    await dialPhone(phone)
  }

  return (
    <div className="flex min-h-[420px] items-center justify-center py-8">
      <form
        onSubmit={handleDial}
        className="w-full max-w-xs rounded-2xl border border-border bg-card p-5 shadow-sm"
      >
        <div className="flex items-center justify-between border-b border-border pb-3">
          <h2 className="text-base font-semibold">Teclado</h2>
          {phone && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-8"
              aria-label="Apagar último dígito"
              onClick={() => setPhone((prev) => prev.slice(0, -1))}
            >
              <Delete className="size-4" />
            </Button>
          )}
        </div>

        <div className="mt-4 flex flex-col gap-4">
          <Input
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="Digite o número aqui..."
            inputMode="tel"
            className="min-h-11 text-center text-base font-medium tabular-nums"
          />

          <div className="grid grid-cols-3 gap-2.5">
            {KEYPAD_DIGITS.map((digit) => (
              <Button
                key={digit}
                type="button"
                variant="outline"
                className="h-12 text-lg font-medium"
                onClick={() => setPhone((prev) => `${prev}${digit}`)}
              >
                {digit}
              </Button>
            ))}
          </div>

          <Button
            type="submit"
            className="min-h-12 w-full gap-2 bg-emerald-600 text-white hover:bg-emerald-700"
            disabled={isSubmitting || phone.replace(/\D/g, "").length < 8}
          >
            <Phone className="size-4" />
            Ligar
          </Button>
        </div>
      </form>
    </div>
  )
}
