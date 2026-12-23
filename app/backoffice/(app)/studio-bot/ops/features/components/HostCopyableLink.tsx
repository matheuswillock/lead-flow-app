"use client"

import { ExternalLink } from "lucide-react"
import ButtonCopy from "@/components/smoothui/button-copy"
import { toast } from "@/components/smoothui/toast"
import { Button } from "@/components/reui/button"
import { Field, FieldDescription, FieldLabel } from "@/components/reui/field"
import { Input } from "@/components/reui/input"

type HostCopyableLinkProps = {
  id: string
  label: string
  href: string
  hint?: string | null
  /** When false, only copy (internal Docker hostnames). Default true. */
  openInBrowser?: boolean
  className?: string
}

export function HostCopyableLink({
  id,
  label,
  href,
  hint,
  openInBrowser = true,
  className,
}: HostCopyableLinkProps) {
  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(href)
      toast.success("Link copiado")
    } catch (error) {
      toast.error("Não foi possível copiar")
      throw error
    }
  }

  return (
    <Field className={className}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <div className="relative">
        <Input
          id={id}
          readOnly
          value={href}
          className="pr-20 font-mono text-xs"
          onFocus={(e) => e.currentTarget.select()}
        />
        <div className="absolute top-0 right-0 flex h-full items-center">
          {openInBrowser ? (
            <Button type="button" variant="ghost" size="icon" asChild>
              <a href={href} target="_blank" rel="noreferrer" aria-label="Abrir link">
                <ExternalLink data-icon="inline-start" />
              </a>
            </Button>
          ) : null}
          <ButtonCopy size="compact" label="Copiar link" onCopy={handleCopy} />
        </div>
      </div>
      {hint ? <FieldDescription>{hint}</FieldDescription> : null}
    </Field>
  )
}
