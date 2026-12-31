"use client"

import { Skeleton } from "@/components/reui/skeleton"
import { BackofficeBetaFeatureCard } from "../components/BackofficeBetaFeatureCard"
import { BackofficeBetaAddDialog } from "../components/BackofficeBetaAddDialog"
import { useBackofficeBeta } from "../context/BackofficeBetaContext"

export function BackofficeBetaContainer({
  grantType = "BETA",
}: {
  grantType?: "BETA" | "EXEMPT"
} = {}) {
  const { features, isLoading } = useBackofficeBeta()
  const isExempt = grantType === "EXEMPT"

  return (
    <div className="flex flex-1 flex-col gap-4 p-4">
      <div>
        <h1 className="text-lg font-semibold">
          {isExempt ? "Usuários Isentos" : "Grupo Beta"}
        </h1>
        <p className="text-sm text-muted-foreground">
          {isExempt
            ? "Gerencie quais masters não pagam por funcionalidades pagas/add-ons e defina o escopo de times."
            : "Gerencie quais masters têm acesso antecipado às funcionalidades beta e defina o escopo de times."}
        </p>
      </div>

      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-48 w-full rounded-lg" />
          ))}
        </div>
      ) : features.length === 0 ? (
        <p className="py-12 text-center text-sm text-muted-foreground">
          {isExempt
            ? "Nenhuma funcionalidade paga ou add-on cadastrada."
            : "Nenhuma funcionalidade com beta ativado. Ative o beta em uma funcionalidade para gerenciar o grupo aqui."}
        </p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {features.map((feature) => (
            <BackofficeBetaFeatureCard
              key={feature.id}
              feature={feature}
              grantType={grantType}
            />
          ))}
        </div>
      )}

      <BackofficeBetaAddDialog />
    </div>
  )
}
