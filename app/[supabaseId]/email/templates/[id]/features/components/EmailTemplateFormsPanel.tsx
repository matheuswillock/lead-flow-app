"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { useParams } from "next/navigation"
import { ClipboardList, Loader2 } from "lucide-react"
import ButtonCopy from "@/components/smoothui/button-copy"
import { toast } from "@/components/smoothui/toast"
import { toUserToastMessage } from "@/lib/ui/to-user-toast-message"
import { useTeamContext } from "@/app/context/TeamContext"
import { Badge } from "@/components/reui/badge"
import { Field, FieldGroup, FieldLabel } from "@/components/reui/field"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/reui/select"
import { Skeleton } from "@/components/reui/skeleton"
import { buildPublicFormLinkEmailSnippet } from "@/lib/email/public-form-link-embed"
import { isApiRequestError } from "@/lib/http/api-request-error"
import { usePublicFormShareBaseUrlInfo } from "@/lib/public-forms/share-base-url/usePublicFormShareBaseUrl"
import { publicFormsClientService } from "@/app/[supabaseId]/forms/features/services/PublicFormsService"
import type { PublicFormListItem } from "@/app/[supabaseId]/forms/features/context/PublicFormsTypes"

function notifyFormsError(context: string, error: unknown, fallback: string) {
  if (!isApiRequestError(error)) {
    console.error(context, error)
  }
  toast.error(toUserToastMessage(error instanceof Error ? error : fallback))
}

export function EmailTemplateFormsPanel({ embedded = false }: { embedded?: boolean }) {
  const params = useParams<{ supabaseId: string }>()
  const supabaseId = params.supabaseId
  const { activeTeamId } = useTeamContext()

  const [forms, setForms] = useState<PublicFormListItem[]>([])
  const [loading, setLoading] = useState(false)
  const [selectedId, setSelectedId] = useState("")
  const inFlightKeyRef = useRef<string | null>(null)
  const lastSuccessKeyRef = useRef<string | null>(null)

  useEffect(() => {
    if (!activeTeamId) return
    const requestKey = `${supabaseId}:${activeTeamId}:published-forms`
    if (inFlightKeyRef.current === requestKey || lastSuccessKeyRef.current === requestKey) return
    inFlightKeyRef.current = requestKey
    setLoading(true)
    void publicFormsClientService
      .list(
        { supabaseId, teamId: activeTeamId },
        {
          page: 1,
          pageSize: 100,
          search: "",
          status: ["published"],
          approvalStatus: [],
        },
      )
      .then((page) => {
        setForms(page.items)
        lastSuccessKeyRef.current = requestKey
        setSelectedId((current) => current || page.items[0]?.id || "")
      })
      .catch((error) => {
        notifyFormsError(
          "[EmailTemplateFormsPanel] loadForms",
          error,
          "Erro ao carregar formulários",
        )
      })
      .finally(() => {
        if (inFlightKeyRef.current === requestKey) inFlightKeyRef.current = null
        setLoading(false)
      })
  }, [activeTeamId, supabaseId])

  const selected = forms.find((item) => item.id === selectedId) ?? null
  // Domínio de formulários VERIFICADO do time ATIVO quando existir (Frente C)
  // — alinha o link copiado com o host que o disparo vai usar de fato. O
  // teamId entra na chave do cache: sem ele, trocar de time devolvia o domínio
  // do time anterior e gerava link que a guarda de tenancy responde 404.
  // `teamDomainHostname` é o que permite ao painel DIZER por onde os links
  // sairão, em vez de trocar de host em silêncio.
  const { baseUrl: shareBaseUrl, teamDomainHostname } =
    usePublicFormShareBaseUrlInfo(activeTeamId)
  const formUrl = selected ? `${shareBaseUrl}/forms/${selected.publicId}` : ""

  const copyToClipboard = useCallback(async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text)
      toast.success(`${label} copiado`)
    } catch {
      toast.error("Não foi possível copiar")
      throw new Error("copy-failed")
    }
  }, [])

  return (
    <div className={embedded ? "flex flex-col gap-4" : "flex flex-col gap-4 p-4"}>
      <div>
        <h3 className="text-sm font-semibold">Formulários</h3>
        <p className="text-xs text-muted-foreground">
          Escolha um formulário publicado para copiar o link ou o botão HTML.
        </p>
        {teamDomainHostname ? (
          <p className="mt-1 text-xs text-muted-foreground" data-testid="forms-share-domain-hint">
            Os links sairão em{" "}
            <span className="font-medium text-foreground">{teamDomainHostname}</span>, o domínio de
            formulários do seu time.
          </p>
        ) : null}
      </div>

      {loading ? (
        <div className="flex flex-col gap-2">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      ) : forms.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed p-6 text-center">
          <ClipboardList className="size-8 text-muted-foreground" />
          <p className="text-xs text-muted-foreground">
            Nenhum formulário publicado. Publique um formulário no CRM para usá-lo aqui.
          </p>
        </div>
      ) : (
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="email-template-form">Formulário</FieldLabel>
            <Select value={selectedId} onValueChange={setSelectedId}>
              <SelectTrigger id="email-template-form">
                <SelectValue placeholder="Selecione" />
              </SelectTrigger>
              <SelectContent>
                {forms.map((form) => (
                  <SelectItem key={form.id} value={form.id}>
                    {form.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>

          {selected ? (
            <div className="flex flex-col gap-3 rounded-lg border bg-card p-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold">{selected.name}</p>
                <Badge variant="outline">Publicado</Badge>
              </div>
              <p className="break-all text-xs text-muted-foreground">{formUrl}</p>
              <div className="flex flex-wrap gap-2">
                <span className="inline-flex items-center gap-0.5 text-xs text-muted-foreground">
                  Link
                  <ButtonCopy
                    size="compact"
                    label="Copiar link"
                    onCopy={() => copyToClipboard(formUrl, "Link")}
                  />
                </span>
                <span className="inline-flex items-center gap-0.5 text-xs text-muted-foreground">
                  HTML
                  <ButtonCopy
                    size="compact"
                    label="Copiar HTML"
                    onCopy={() =>
                      copyToClipboard(
                        buildPublicFormLinkEmailSnippet({
                          formName: selected.name,
                          formUrl,
                        }),
                        "HTML",
                      )
                    }
                  />
                </span>
              </div>
            </div>
          ) : null}
        </FieldGroup>
      )}

      {loading ? (
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <Loader2 className="size-3.5 animate-spin" />
          Carregando formulários...
        </div>
      ) : null}
    </div>
  )
}
