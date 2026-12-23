"use client"

import { useState } from "react"
import { CheckCircle2, XCircle } from "lucide-react"
import { API_CLIENT_BASE } from "@/lib/route-map"
import { toast } from "@/components/smoothui/toast"
import { Badge } from "@/components/reui/badge"
import { Button } from "@/components/reui/button"
import { Input } from "@/components/reui/input"
import { Label } from "@/components/reui/label"
import { normalizePhone } from "@/lib/whatsapp/normalize-phone"

interface WhatsAppVerificationPanelProps {
  supabaseId: string
  phone: string
  savedPhone: string | null
  verifiedAt: string | null
  onVerified: () => void
}

export function WhatsAppVerificationPanel({
  supabaseId,
  phone,
  savedPhone,
  verifiedAt,
  onVerified,
}: WhatsAppVerificationPanelProps) {
  const [code, setCode] = useState("")
  const [challengeId, setChallengeId] = useState<string | null>(null)
  const [challengePhone, setChallengePhone] = useState<string | null>(null)
  const [isRequesting, setIsRequesting] = useState(false)
  const [isVerifying, setIsVerifying] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const normalizedPhone = normalizePhone(phone)
  const normalizedSavedPhone = savedPhone ? normalizePhone(savedPhone) : ""
  const phoneMatchesSavedValue = Boolean(
    normalizedPhone && normalizedSavedPhone && normalizedPhone === normalizedSavedPhone,
  )
  const isValidWhatsAppPhone = /^[1-9]\d{7,14}$/.test(normalizedPhone)
  const isCurrentPhoneVerified = Boolean(verifiedAt && phoneMatchesSavedValue)
  const isCurrentChallenge = Boolean(
    challengeId && challengePhone === normalizedPhone && phoneMatchesSavedValue,
  )
  const canRequestCode =
    phoneMatchesSavedValue && isValidWhatsAppPhone && !isCurrentPhoneVerified

  async function requestCode() {
    if (!canRequestCode || isRequesting || isVerifying) return
    setIsRequesting(true)
    setError(null)
    try {
      const response = await fetch(`${API_CLIENT_BASE}/profiles/${supabaseId}/whatsapp-verification/request-code`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: phone.trim() }),
      })
      const result = await response.json() as { success?: boolean; challengeId?: string; error?: string }
      if (!response.ok || !result.success || !result.challengeId) {
        const message = result.error || "Não foi possível enviar o código. Confira o número e tente novamente."
        setError(message)
        toast.error(message)
        return
      }
      setChallengeId(result.challengeId)
      setChallengePhone(normalizedPhone)
      setCode("")
      toast.success("Código de verificação enviado para o seu WhatsApp.")
    } catch {
      const message = "Não foi possível enviar o código. Verifique sua conexão e tente novamente."
      setError(message)
      toast.error(message)
    } finally {
      setIsRequesting(false)
    }
  }

  async function verifyCode() {
    if (!challengeId || !isCurrentChallenge) return
    setIsVerifying(true)
    setError(null)
    try {
      const response = await fetch(`${API_CLIENT_BASE}/profiles/${supabaseId}/whatsapp-verification/verify-code`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ challengeId, code }),
      })
      const result = await response.json() as { success?: boolean; error?: string }
      if (!response.ok || !result.success) {
        const message = result.error || "Código inválido ou expirado. Confira e tente novamente."
        setError(message)
        toast.error(message)
        return
      }
      setChallengeId(null)
      setChallengePhone(null)
      setCode("")
      toast.success("WhatsApp verificado com sucesso!")
      onVerified()
    } catch {
      const message = "Não foi possível confirmar o código. Verifique sua conexão e tente novamente."
      setError(message)
      toast.error(message)
    } finally {
      setIsVerifying(false)
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Badge
          variant="outline"
          role="status"
          className={
            isCurrentPhoneVerified
              ? "gap-1.5 border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
              : "gap-1.5 border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-400"
          }
        >
          {isCurrentPhoneVerified ? (
            <CheckCircle2 className="size-3.5" aria-hidden="true" />
          ) : (
            <XCircle className="size-3.5" aria-hidden="true" />
          )}
          <span>{isCurrentPhoneVerified ? "WhatsApp verificado" : "WhatsApp não verificado"}</span>
        </Badge>
      </div>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <Button
          type="button"
          variant="outline"
          className="h-11 min-h-11 shrink-0"
          onClick={() => void requestCode()}
          disabled={!canRequestCode || isRequesting || isVerifying}
        >
          {isRequesting ? "Enviando código..." : "Enviar código"}
        </Button>
      </div>
      <p id="whatsapp-phone-hint" className="text-xs text-muted-foreground">
        {!phone.trim()
          ? "Cadastre e salve um telefone para receber notificações da agenda."
          : !phoneMatchesSavedValue
            ? "Salve as alterações antes de solicitar um código para este telefone."
            : isCurrentPhoneVerified
              ? "Este telefone está confirmado para as notificações da agenda."
              : "Confirme este telefone para receber notificações da agenda."}
      </p>
      {isCurrentChallenge && (
        <div className="flex flex-col gap-2 pt-2 sm:flex-row sm:items-end">
          <div className="flex-1 space-y-2">
            <Label htmlFor="whatsapp-code">Código de verificação</Label>
            <Input
              id="whatsapp-code"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              className="h-11 min-h-11 w-full"
              value={code}
              onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
              onKeyDown={(event) => {
                if (event.key !== "Enter") return
                event.preventDefault()
                if (code.length === 6 && !isVerifying) {
                  void verifyCode()
                }
              }}
              disabled={isVerifying}
            />
          </div>
          <Button
            type="button"
            className="h-11 min-h-11 shrink-0"
            onClick={() => void verifyCode()}
            disabled={code.length !== 6 || isVerifying}
          >
            {isVerifying ? "Confirmando..." : "Confirmar código"}
          </Button>
        </div>
      )}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </div>
  )
}
