"use client"

import { useState } from "react"
import { CheckCircle2, XCircle } from "lucide-react"
import { API_CLIENT_BASE } from "@/lib/route-map"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

interface WhatsAppVerificationPanelProps {
  supabaseId: string
  whatsappPhone: string | null
  verifiedAt: string | null
  onVerified: () => void
}

export function WhatsAppVerificationPanel({
  supabaseId,
  whatsappPhone,
  verifiedAt,
  onVerified,
}: WhatsAppVerificationPanelProps) {
  const [phone, setPhone] = useState(whatsappPhone ?? "")
  const [code, setCode] = useState("")
  const [challengeId, setChallengeId] = useState<string | null>(null)
  const [isRequesting, setIsRequesting] = useState(false)
  const [isVerifying, setIsVerifying] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const isCurrentPhoneVerified = Boolean(verifiedAt && phone === whatsappPhone)
  const isVerifiedStatus = Boolean(verifiedAt)

  async function requestCode() {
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
        setError(result.error || "Não foi possível enviar o código. Confira o número e tente novamente.")
        return
      }
      setChallengeId(result.challengeId)
      setCode("")
    } catch {
      setError("Não foi possível enviar o código. Verifique sua conexão e tente novamente.")
    } finally {
      setIsRequesting(false)
    }
  }

  async function verifyCode() {
    if (!challengeId) return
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
        setError(result.error || "Código inválido ou expirado. Confira e tente novamente.")
        return
      }
      setChallengeId(null)
      onVerified()
    } catch {
      setError("Não foi possível confirmar o código. Verifique sua conexão e tente novamente.")
    } finally {
      setIsVerifying(false)
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Label htmlFor="whatsapp-phone">WhatsApp para notificações</Label>
        <Badge
          variant="outline"
          role="status"
          className={
            isVerifiedStatus
              ? "gap-1.5 border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
              : "gap-1.5 border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-400"
          }
        >
          {isVerifiedStatus ? (
            <CheckCircle2 className="size-3.5" aria-hidden="true" />
          ) : (
            <XCircle className="size-3.5" aria-hidden="true" />
          )}
          <span>{isVerifiedStatus ? "WhatsApp verificado" : "WhatsApp não verificado"}</span>
        </Badge>
      </div>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Input
          id="whatsapp-phone"
          aria-label="Número de WhatsApp"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          placeholder="+5511999999999"
          value={phone}
          onChange={(event) => {
            setPhone(event.target.value)
            setChallengeId(null)
            setCode("")
          }}
          onKeyDown={(event) => {
            if (event.key !== "Enter") return
            event.preventDefault()
            if (phone.trim() && !isRequesting && !isVerifying && !isCurrentPhoneVerified) {
              void requestCode()
            }
          }}
          aria-describedby="whatsapp-phone-hint"
          className="h-11 min-h-11 w-full sm:flex-1"
          disabled={isRequesting || isVerifying}
        />
        <Button
          type="button"
          variant="outline"
          className="h-11 min-h-11 shrink-0"
          onClick={() => void requestCode()}
          disabled={!phone.trim() || isRequesting || isVerifying || isCurrentPhoneVerified}
        >
          {isRequesting ? "Enviando código..." : "Enviar código"}
        </Button>
      </div>
      <p id="whatsapp-phone-hint" className="text-xs text-muted-foreground">
        Informe o número com código do país (ex.: +5511999999999) para receber notificações da agenda.
      </p>
      {challengeId && (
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
