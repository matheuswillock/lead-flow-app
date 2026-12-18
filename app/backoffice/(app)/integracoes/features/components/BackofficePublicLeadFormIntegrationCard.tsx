"use client"

import { ExternalLink, FileText } from "lucide-react"
import ButtonCopy from "@/components/smoothui/button-copy"
import { toast } from "@/components/smoothui/toast"
import { Badge } from "@/components/reui/badge"
import { Button } from "@/components/reui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/reui/card"
import { Input } from "@/components/reui/input"
import { Label } from "@/components/reui/label"
import { getFullUrl } from "@/lib/utils/app-url"

export function BackofficePublicLeadFormIntegrationCard() {
  const url = getFullUrl("/backoffice-lead-form")

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(url)
      toast.success("URL copiada")
    } catch (err) {
      console.error("[BackofficePublicLeadFormIntegrationCard][copy]", err)
      toast.error("Não foi possível copiar")
      throw err
    }
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <CardTitle>Formulário público de leads</CardTitle>
            <Badge variant="secondary">Público</Badge>
          </div>
          <CardDescription>
            Compartilhe este link para receber leads diretamente no CRM do backoffice. Não exige
            login — diferente do cadastro rápido (3CPlus).
          </CardDescription>
        </div>
        <div className="flex size-10 shrink-0 items-center justify-center rounded-md bg-primary/10">
          <FileText className="size-5 text-primary" />
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        <Label htmlFor="backoffice-public-lead-form-url">URL do formulário</Label>
        <div className="flex items-center gap-2">
          <Input
            id="backoffice-public-lead-form-url"
            value={url}
            readOnly
            className="font-mono text-xs"
          />
          <ButtonCopy label="Copiar URL" onCopy={handleCopy} />
          <Button type="button" variant="outline" size="icon" asChild title="Abrir formulário">
            <a href={url} target="_blank" rel="noopener noreferrer">
              <ExternalLink data-icon />
            </a>
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}
