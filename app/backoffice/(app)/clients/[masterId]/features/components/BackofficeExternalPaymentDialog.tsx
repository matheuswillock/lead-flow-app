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
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/reui/field"
import { Input } from "@/components/reui/input"
import { PAYMENT_PROOF_ACCEPT, validatePaymentProof } from "@/lib/billing/payment-proof"
import { toUserToastMessage } from "@/lib/ui/to-user-toast-message"

const REFERENCE_FIELD_ID = "external-payment-reference"
const PROOF_URL_FIELD_ID = "external-payment-proof-url"
const PROOF_FILE_FIELD_ID = "external-payment-proof-file"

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
  /** Troca o campo de URL pelo envio do arquivo do comprovante. */
  acceptsProofFile?: boolean
  onOpenChange: (open: boolean) => void
  onConfirm: (input: { reference: string; proofUrl: string | null; proofFile?: File | null }) => Promise<string>
}

export function BackofficeExternalPaymentDialog({
  open,
  invoiceLabel,
  isSubmitting,
  acceptsProofFile = false,
  onOpenChange,
  onConfirm,
}: BackofficeExternalPaymentDialogProps) {
  const [reference, setReference] = useState("")
  const [proofUrl, setProofUrl] = useState("")
  const [referenceError, setReferenceError] = useState<string | null>(null)
  const [proofUrlError, setProofUrlError] = useState<string | null>(null)
  const [proofFile, setProofFile] = useState<File | null>(null)
  const [proofFileError, setProofFileError] = useState<string | null>(null)

  useEffect(() => {
    if (open) {
      setReference("")
      setProofUrl("")
      setReferenceError(null)
      setProofUrlError(null)
      setProofFile(null)
      setProofFileError(null)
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

    const fileError = proofFile ? validatePaymentProof(proofFile) : null
    if (fileError) {
      setProofFileError(fileError)
      document.getElementById(PROOF_FILE_FIELD_ID)?.focus()
      return
    }

    try {
      const message = await onConfirm({
        reference: trimmedReference,
        proofUrl: trimmedProofUrl,
        ...(acceptsProofFile ? { proofFile } : {}),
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
              {acceptsProofFile ? (
                <Field data-invalid={proofFileError ? true : undefined}>
                  <FieldLabel htmlFor={PROOF_FILE_FIELD_ID}>Comprovante (opcional)</FieldLabel>
                  <Input
                    id={PROOF_FILE_FIELD_ID}
                    type="file"
                    accept={PAYMENT_PROOF_ACCEPT}
                    onChange={(event) => {
                      const file = event.target.files?.[0] ?? null
                      setProofFile(file)
                      setProofFileError(file ? validatePaymentProof(file) : null)
                    }}
                    disabled={isSubmitting}
                    aria-invalid={proofFileError ? true : undefined}
                    aria-describedby={`${PROOF_FILE_FIELD_ID}-hint ${PROOF_FILE_FIELD_ID}-error`}
                    className="cursor-pointer max-lg:h-11 file:mr-3 file:cursor-pointer"
                  />
                  <FieldDescription id={`${PROOF_FILE_FIELD_ID}-hint`}>
                    PDF, JPG, PNG ou WebP, com até 4 MB.
                  </FieldDescription>
                  <FieldError id={`${PROOF_FILE_FIELD_ID}-error`}>{proofFileError}</FieldError>
                </Field>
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
