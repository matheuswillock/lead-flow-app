"use client"

import { useEffect, useState } from "react"
import { LayoutTemplate } from "lucide-react"
import ButtonCopy from "@/components/smoothui/button-copy"
import { useParams } from "next/navigation"
import { useTeamContext } from "@/app/context/TeamContext"
import { API_CLIENT_BASE } from "@/lib/route-map"
import { buildLandingPageLinkEmailSnippet } from "@/lib/email/landing-page-link-embed"
import { Field, FieldGroup, FieldLabel } from "@/components/reui/field"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/reui/select"
import { Skeleton } from "@/components/reui/skeleton"
import { toast } from "@/components/smoothui/toast"
import { useFeatureAccess } from "@/app/context/FeatureAccessContext"
import { FEATURE_SLUGS } from "@/lib/features/feature-slugs"

type Landing = { id: string; publicId: string; name: string; status: string }

export function EmailTemplateLandingPagesPanel({ embedded = false }: { embedded?: boolean }) {
  const params = useParams<{ supabaseId: string }>()
  const { activeTeamId } = useTeamContext()
  const { hasAccess } = useFeatureAccess()
  const [landings, setLandings] = useState<Landing[]>([])
  const [hostname, setHostname] = useState<string | null>(null)
  const [selectedId, setSelectedId] = useState("")
  const [loading, setLoading] = useState(false)
  useEffect(() => {
    if (!activeTeamId) return
    setLoading(true)
    const headers = { "x-supabase-user-id": params.supabaseId, "x-team-id": activeTeamId }
    void Promise.all([
      fetch(`${API_CLIENT_BASE}/teams/${activeTeamId}/landing-pages`, { headers }).then((response) => response.json()),
      fetch(`${API_CLIENT_BASE}/email/settings/studio-domain`, { headers }).then((response) => response.json()),
    ]).then(([landingsOutput, domainOutput]) => {
      setLandings(Array.isArray(landingsOutput.result) ? landingsOutput.result.filter((landing: Landing) => landing.status === "published") : [])
      setHostname(domainOutput.result?.studioDomain?.status === "verified" ? domainOutput.result.studioDomain.hostname : null)
    }).catch(() => toast.error("Não foi possível carregar as landing pages")).finally(() => setLoading(false))
  }, [activeTeamId, params.supabaseId])

  const selected = landings.find((landing) => landing.id === selectedId) ?? null
  const landingUrl = selected && hostname ? `https://${hostname}/conversao/${selected.publicId}` : ""
  const copy = async (value: string, label: string) => { try { await navigator.clipboard.writeText(value) } catch (error) { toast.error("Não foi possível copiar"); throw error } toast.success(`${label} copiado`) }

  if (!hasAccess(FEATURE_SLUGS.EMAIL_LANDING_PAGES)) return null

  return <div className={embedded ? "flex flex-col gap-4" : "flex flex-col gap-4 p-4"}>
    <div><h3 className="text-sm font-semibold">Landing pages de cotação</h3><p className="text-xs text-muted-foreground">Escolha uma landing publicada para inserir no e-mail.</p></div>
    {loading ? <Skeleton className="h-24 w-full" /> : landings.length === 0 ? <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed p-6 text-center"><LayoutTemplate className="size-8 text-muted-foreground" /><p className="text-xs text-muted-foreground">Nenhuma landing publicada.</p></div> : <FieldGroup><Field><FieldLabel>Landing page</FieldLabel><Select value={selectedId} onValueChange={setSelectedId}><SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger><SelectContent>{landings.map((landing) => <SelectItem key={landing.id} value={landing.id}>{landing.name}</SelectItem>)}</SelectContent></Select></Field>{selected && landingUrl ? <div className="grid gap-3 rounded-lg border bg-card p-3"><p className="break-all text-xs text-muted-foreground">{landingUrl}</p><div className="flex flex-wrap gap-2"><span className="inline-flex items-center gap-0.5 text-xs text-muted-foreground">Link<ButtonCopy size="compact" label="Copiar link" onCopy={() => copy(landingUrl, "Link")} /></span><span className="inline-flex items-center gap-0.5 text-xs text-muted-foreground">HTML<ButtonCopy size="compact" label="Copiar HTML" onCopy={() => copy(buildLandingPageLinkEmailSnippet({ landingName: selected.name, landingUrl }), "HTML")} /></span></div></div> : null}</FieldGroup>}
  </div>
}
