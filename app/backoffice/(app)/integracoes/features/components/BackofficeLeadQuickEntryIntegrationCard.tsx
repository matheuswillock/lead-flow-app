"use client"

import { UserPlus } from "lucide-react"
import ButtonCopy from "@/components/smoothui/button-copy"
import { toast } from "@/components/smoothui/toast"
import { Badge } from "@/components/reui/badge"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/reui/card"
import { Input } from "@/components/reui/input"
import { Label } from "@/components/reui/label"
import { getFullUrl } from "@/lib/utils/app-url"

export function BackofficeLeadQuickEntryIntegrationCard() {
  const url = getFullUrl("/backoffice/lead-quick-entry")

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(url)
      toast.success("URL copiada")
    } catch (err) {
      console.error("[BackofficeLeadQuickEntryIntegrationCard][copy]", err)
      toast.error("Não foi possível copiar")
      throw err
    }
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <CardTitle>Cadastro rápido de leads (3CPlus)</CardTitle>
            <Badge variant="secondary">Autenticado</Badge>
          </div>
          <CardDescription>
            Link para configurar como screen-pop na 3CPlus. O SDR precisa estar logado no
            Backoffice para usar — não é um formulário público.
          </CardDescription>
        </div>
        <div className="flex size-10 shrink-0 items-center justify-center rounded-md bg-primary/10">
          <UserPlus className="size-5 text-primary" />
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        <Label htmlFor="backoffice-lead-quick-entry-url">URL do formulário</Label>
        <div className="flex items-center gap-2">
          <Input
            id="backoffice-lead-quick-entry-url"
            value={url}
            readOnly
            className="font-mono text-xs"
          />
          <ButtonCopy label="Copiar URL" onCopy={handleCopy} />
        </div>
      </CardContent>
    </Card>
  )
}
