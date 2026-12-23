"use client"

import { useState } from "react"
import Link from "next/link"
import { useParams, useRouter } from "next/navigation"
import { MessageCircle } from "lucide-react"
import { toast } from "sonner"
import { Badge } from "@/components/reui/badge"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/reui/card"
import SmoothButton from "@/components/smoothui/smooth-button"
import { Button } from "@/components/reui/button"
import { useFeatureAccess } from "@/app/context/FeatureAccessContext"
import { useTeamContext } from "@/app/context/TeamContext"
import { useUserContext } from "@/app/context/UserContext"
import { FEATURE_SLUGS } from "@/lib/features/feature-slugs"
import { whatsAppStudioService } from "@/app/[supabaseId]/whatsapp/features/services/WhatsAppStudioService"

export function WhatsAppStudioAddonCard() {
  const router = useRouter()
  const params = useParams<{ supabaseId: string }>()
  const supabaseId = params?.supabaseId ?? ""
  const { activeTeamId } = useTeamContext()
  const { user } = useUserContext()
  const { hasAccess, showsBetaLabel } = useFeatureAccess()
  const [isLoading, setIsLoading] = useState(false)

  const hasAddon = hasAccess(FEATURE_SLUGS.WHATSAPP)
  const isInBeta = showsBetaLabel(FEATURE_SLUGS.WHATSAPP)

  if (!hasAddon && !isInBeta) {
    return null
  }

  const handleContract = async () => {
    if (!activeTeamId) return
    setIsLoading(true)
    try {
      const { checkoutUrl } = await whatsAppStudioService.createAddonCheckout(activeTeamId)
      router.push(checkoutUrl)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Erro ao iniciar contratação")
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <Card className="mt-6">
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <MessageCircle className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <CardTitle className="text-base">Add-on: WhatsApp Studio</CardTitle>
              <Badge variant="secondary">Beta</Badge>
            </div>
            <CardDescription>
              1 número de WhatsApp conectado via QR Code compartilhado com todo o time.
            </CardDescription>
          </div>
        </div>

        <Badge variant={hasAddon ? "default" : "outline"}>
          {hasAddon ? "Ativo" : "Não contratado"}
        </Badge>
      </CardHeader>

      <CardContent className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {hasAddon
            ? "Seu time já tem acesso ao WhatsApp Studio."
            : "Contrate o add-on para liberar conversas simples, foto no card do lead e atribuição SDR/Closer."}
        </p>

        {hasAddon ? (
          <Button type="button" variant="outline" asChild className="min-h-11">
            <Link href={`/${supabaseId}/whatsapp`}>Abrir WhatsApp Studio</Link>
          </Button>
        ) : user?.isMaster ? (
          <SmoothButton
            type="button"
            disabled={isLoading}
            onClick={handleContract}
            className="min-h-11"
          >
            {isLoading ? "Abrindo checkout..." : "Contratar WhatsApp Studio"}
          </SmoothButton>
        ) : (
          <span className="text-xs text-muted-foreground">
            Disponível para contratação pelo Master da conta.
          </span>
        )}
      </CardContent>
    </Card>
  )
}
