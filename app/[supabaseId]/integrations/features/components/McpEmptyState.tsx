"use client"

import { Bot } from "lucide-react"
import { Button } from "@/components/reui/button"
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/reui/empty"

type McpEmptyStateProps = {
  onShowInstall: () => void
}

export function McpEmptyState({ onShowInstall }: McpEmptyStateProps) {
  return (
    <Empty className="border">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Bot />
        </EmptyMedia>
        <EmptyTitle>Nenhum assistente conectado</EmptyTitle>
        <EmptyDescription>
          Quando você conectar um assistente, ele aparece aqui com o time autorizado e as permissões.
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button size="sm" variant="outline" onClick={onShowInstall}>
          Ver passo a passo
        </Button>
      </EmptyContent>
    </Empty>
  )
}
