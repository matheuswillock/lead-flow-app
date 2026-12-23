"use client"

import { Plus, Users } from "lucide-react"
import { Button } from "@/components/reui/button"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/reui/empty"
import { ReadOnlyActionGuard } from "./ReadOnlyActionGuard"
import { useIsReadOnlyAccess } from "./useIsReadOnlyAccess"

/** Estado vazio do CRM e do board quando o time ainda não tem nenhum lead. */
export function NoLeadsEmpty({ onNewLead }: { onNewLead: () => void }) {
  const isReadOnlyAccess = useIsReadOnlyAccess()

  return (
    <Empty className="flex-1">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Users />
        </EmptyMedia>
        <EmptyTitle>Nenhum lead ainda</EmptyTitle>
        <EmptyDescription>
          Cadastre o primeiro lead do time para começar a acompanhar o funil.
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <ReadOnlyActionGuard isReadOnly={isReadOnlyAccess}>
          <Button onClick={onNewLead} className="max-lg:h-11">
            <Plus className="mr-2 size-4" />
            Novo lead
          </Button>
        </ReadOnlyActionGuard>
      </EmptyContent>
    </Empty>
  )
}
