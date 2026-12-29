"use client"

import { useRef, useState } from "react"
import { FileText, Paperclip, X } from "lucide-react"
import {
  Attachment,
  AttachmentAction,
  AttachmentActions,
  AttachmentContent,
  AttachmentDescription,
  AttachmentMedia,
  AttachmentTitle,
} from "@/components/reui/attachment"
import { Button } from "@/components/reui/button"
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/reui/field"
import { PAYMENT_PROOF_ACCEPT, PAYMENT_PROOF_MAX_FILES, validatePaymentProof } from "@/lib/billing/payment-proof"

const FIELD_ID = "external-payment-proof-files"

const fileKey = (file: File) => `${file.name}:${file.size}:${file.lastModified}`

function formatFileSize(bytes: number): string {
  const megabytes = bytes / (1024 * 1024)
  return megabytes >= 0.1
    ? `${megabytes.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`
}

/** Soma os escolhidos aos já anexados; o que não serve fica de fora e vira mensagem. */
function addProofFiles(current: readonly File[], chosen: readonly File[]): { files: File[]; error: string | null } {
  const files = [...current]
  let error: string | null = null
  for (const file of chosen) {
    if (files.some((item) => fileKey(item) === fileKey(file))) continue
    const refusal = validatePaymentProof(file)
    if (refusal) {
      error ??= `${file.name}: ${refusal}`
    } else if (files.length === PAYMENT_PROOF_MAX_FILES) {
      error ??= `Anexe no máximo ${PAYMENT_PROOF_MAX_FILES} comprovantes. ${file.name} ficou de fora`
    } else {
      files.push(file)
    }
  }
  return { files, error }
}

type PaymentProofFieldProps = {
  files: File[]
  disabled: boolean
  onChange: (files: File[]) => void
}

export function PaymentProofField({ files, disabled, onChange }: PaymentProofFieldProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [error, setError] = useState<string | null>(null)
  const isFull = files.length >= PAYMENT_PROOF_MAX_FILES

  function handleChoose(event: React.ChangeEvent<HTMLInputElement>) {
    const result = addProofFiles(files, Array.from(event.target.files ?? []))
    // Limpa o campo para que o mesmo arquivo possa ser escolhido de novo depois de removido.
    event.target.value = ""
    setError(result.error)
    onChange(result.files)
  }

  return (
    <Field data-invalid={error ? true : undefined}>
      <FieldLabel htmlFor={FIELD_ID}>Comprovantes (opcional)</FieldLabel>
      <FieldDescription id={`${FIELD_ID}-hint`}>
        {files.length} de {PAYMENT_PROOF_MAX_FILES} anexos. PDF, JPG, PNG ou WebP, com até 4 MB cada.
      </FieldDescription>
      <FieldError id={`${FIELD_ID}-error`}>{error}</FieldError>
      <input
        ref={inputRef}
        id={FIELD_ID}
        type="file"
        multiple
        accept={PAYMENT_PROOF_ACCEPT}
        disabled={disabled || isFull}
        onChange={handleChoose}
        tabIndex={-1}
        className="sr-only"
      />
      {files.length > 0 ? (
        <ul className="flex flex-col gap-2">
          {files.map((file) => (
            <li key={fileKey(file)}>
              <Attachment size="sm" className="w-full flex-nowrap">
                <AttachmentMedia>
                  <FileText aria-hidden />
                </AttachmentMedia>
                <AttachmentContent>
                  <AttachmentTitle title={file.name}>{file.name}</AttachmentTitle>
                  <AttachmentDescription>{formatFileSize(file.size)}</AttachmentDescription>
                </AttachmentContent>
                <AttachmentActions>
                  <AttachmentAction
                    type="button"
                    aria-label={`Remover ${file.name}`}
                    disabled={disabled}
                    className="max-lg:size-11"
                    onClick={() => {
                      setError(null)
                      onChange(files.filter((item) => item !== file))
                    }}
                  >
                    <X />
                  </AttachmentAction>
                </AttachmentActions>
              </Attachment>
            </li>
          ))}
        </ul>
      ) : null}
      <Button
        type="button"
        variant="outline"
        disabled={disabled || isFull}
        aria-describedby={`${FIELD_ID}-hint ${FIELD_ID}-error`}
        onClick={() => inputRef.current?.click()}
        className="max-lg:min-h-11"
      >
        <Paperclip data-icon="inline-start" />
        {files.length > 0 ? "Adicionar mais" : "Anexar comprovantes"}
      </Button>
    </Field>
  )
}
