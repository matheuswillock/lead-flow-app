"use client"

import Link from "next/link"
import { ArrowLeft, Clock, Lock } from "lucide-react"
import { Badge } from "@/components/reui/badge"
import { Button } from "@/components/reui/button"

interface FeatureWaitlistBlockedPanelProps {
  supabaseId: string
  featureName?: string
}

export function FeatureWaitlistBlockedPanel({
  supabaseId,
  featureName = "Esta funcionalidade",
}: FeatureWaitlistBlockedPanelProps) {
  return (
    <div className="flex min-h-0 flex-1 items-center justify-center px-4 py-10 md:px-8">
      <div className="flex w-full max-w-md flex-col items-center gap-4 text-center">
        <div className="flex size-12 items-center justify-center rounded-full border border-border bg-muted/40">
          <Lock className="size-5 text-muted-foreground" aria-hidden />
        </div>
        <Badge variant="secondary" className="gap-1.5 bg-primary/15 text-primary hover:bg-primary/15">
          <Clock className="size-3.5" aria-hidden />
          Em breve
        </Badge>
        <div className="space-y-1.5">
          <h1 className="text-lg font-semibold text-foreground">Acesso restrito à gestão</h1>
          <p className="text-sm leading-relaxed text-muted-foreground">
            {featureName} está em fase de pré-lançamento. Somente usuários Master e Manager podem acessar esta página para entrar na lista de espera.
          </p>
        </div>
        <Button asChild variant="outline" className="mt-1 max-lg:h-11 sm:min-w-48">
          <Link href={`/${supabaseId}/crm`}>
            <ArrowLeft className="size-4" aria-hidden />
            Voltar ao CRM
          </Link>
        </Button>
      </div>
    </div>
  )
}
