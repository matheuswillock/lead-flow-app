"use client"

import { useEffect, useState } from "react"
import { toast } from "@/components/smoothui/toast"
import { Button } from "@/components/reui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/reui/dialog"
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/reui/field"
import { Input } from "@/components/reui/input"
import { toUserToastMessage } from "@/lib/ui/to-user-toast-message"
import { PaymentProofField } from "./PaymentProofField"

const REFERENCE_FIELD_ID = "external-payment-reference"
const PROOF_URL_FIELD_ID = "external-payment-proof-url"

function isHttpUrl(value: string): boolean {
  try {
    const { protocol } = new URL(value)
    return protocol === "http:" || protocol === "https:"
  } catch {
    return false
  }
}

interface BackofficeExternalPaymentDialogProps {
  open: boolean
  invoiceLabel: string | null
  isSubmitting: boolean
  /** Troca o campo de URL pelo envio dos arquivos de comprovante. */
  acceptsProofFiles?: boolean
  onOpenChange: (open: boolean) => void
  onConfirm: (input: { reference: string; proofUrl: string | null; proofFiles?: File[] }) => Promise<string>
}

export function BackofficeExternalPaymentDialog({
  open,
  invoiceLabel,
  isSubmitting,
  acceptsProofFiles = false,
  onOpenChange,
  onConfirm,
}: BackofficeExternalPaymentDialogProps) {
  const [reference, setReference] = useState("")
  const [proofUrl, setProofUrl] = useState("")
  const [referenceError, setReferenceError] = useState<string | null>(null)
  const [proofUrlError, setProofUrlError] = useState<string | null>(null)
  const [proofFiles, setProofFiles] = useState<File[]>([])

  useEffect(() => {
    if (open) {
      setReference("")
      setProofUrl("")
      setReferenceError(null)
      setProofUrlError(null)
      setProofFiles([])
    }
  }, [open])

  async function handleSubmit() {
    if (isSubmitting) return

    const trimmedReference = reference.trim()
    if (!trimmedReference) {
      setReferenceError("Informe a referência do pagamento externo.")
      document.getElementById(REFERENCE_FIELD_ID)?.focus()
      return
    }

    const trimmedProofUrl = proofUrl.trim() || null
    if (trimmedProofUrl && !isHttpUrl(trimmedProofUrl)) {
      setProofUrlError("Informe uma URL válida para o comprovante, começando com http:// ou https://.")
      document.getElementById(PROOF_URL_FIELD_ID)?.focus()
      return
    }

    try {
      const message = await onConfirm({
        reference: trimmedReference,
        proofUrl: trimmedProofUrl,
        ...(acceptsProofFiles ? { proofFiles } : {}),
      })
      toast.success(message)
      onOpenChange(false)
    } catch (error) {
      toast.error(toUserToastMessage(error))
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (isSubmitting) return
        onOpenChange(nextOpen)
      }}
    >
      <DialogContent className="flex max-h-[90vh] flex-col sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="pr-6">Marcar como paga externamente</DialogTitle>
          <DialogDescription>
            Registre a baixa manual da fatura{invoiceLabel ? ` ${invoiceLabel}` : ""} paga fora do
            sistema. A cobrança aberta no provedor é cancelada antes; quando ele não permite cancelar, a baixa é
            recusada para o cliente não pagar duas vezes.
          </DialogDescription>
        </DialogHeader>

        <form
          noValidate
          className="flex min-h-0 flex-1 flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault()
            void handleSubmit()
          }}
        >
          <div className="flex-1 overflow-y-auto p-1">
            <FieldGroup>
              <Field data-invalid={referenceError ? true : undefined}>
                <FieldLabel htmlFor={REFERENCE_FIELD_ID}>Referência *</FieldLabel>
                <Input
                  id={REFERENCE_FIELD_ID}
                  placeholder="Ex.: PIX-2026-001 ou Recibo #42"
                  value={reference}
                  onChange={(event) => {
                    setReference(event.target.value)
                    setReferenceError(null)
                  }}
                  disabled={isSubmitting}
                  aria-required="true"
                  aria-invalid={referenceError ? true : undefined}
                  aria-describedby={referenceError ? `${REFERENCE_FIELD_ID}-error` : undefined}
                  className="max-lg:min-h-11"
                />
                <FieldError id={`${REFERENCE_FIELD_ID}-error`}>{referenceError}</FieldError>
              </Field>
              {acceptsProofFiles ? (
                <PaymentProofField files={proofFiles} disabled={isSubmitting} onChange={setProofFiles} />
              ) : (
                <Field data-invalid={proofUrlError ? true : undefined}>
                  <FieldLabel htmlFor={PROOF_URL_FIELD_ID}>Comprovante (URL opcional)</FieldLabel>
                  <Input
                    id={PROOF_URL_FIELD_ID}
                    type="url"
                    placeholder="https://..."
                    value={proofUrl}
                    onChange={(event) => {
                      setProofUrl(event.target.value)
                      setProofUrlError(null)
                    }}
                    disabled={isSubmitting}
                    aria-invalid={proofUrlError ? true : undefined}
                    aria-describedby={proofUrlError ? `${PROOF_URL_FIELD_ID}-error` : undefined}
                    className="max-lg:min-h-11"
                  />
                  <FieldError id={`${PROOF_URL_FIELD_ID}-error`}>{proofUrlError}</FieldError>
                </Field>
              )}
            </FieldGroup>
          </div>

          <DialogFooter className="max-lg:gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={isSubmitting}
              onClick={() => onOpenChange(false)}
              className="max-lg:min-h-11"
            >
              Voltar
            </Button>
            <Button type="submit" disabled={isSubmitting} className="max-lg:min-h-11">
              {isSubmitting ? "Confirmando..." : "Confirmar pagamento"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
