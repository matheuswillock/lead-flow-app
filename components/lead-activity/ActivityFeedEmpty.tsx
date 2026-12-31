import { MessageSquare } from "lucide-react"
import { Button } from "@/components/reui/button"
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/reui/empty"

/** Com `onClearFilter`, o feed tem atividades e só o filtro escolhido está vazio. */
export function ActivityFeedEmpty({ onClearFilter }: { onClearFilter?: () => void }) {
  return (
    <Empty className="p-6 md:p-6">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <MessageSquare aria-hidden />
        </EmptyMedia>
        <EmptyTitle>{onClearFilter ? "Nada neste filtro" : "Nenhuma atividade registrada"}</EmptyTitle>
        <EmptyDescription>
          {onClearFilter
            ? "Este lead tem outras atividades. Veja todas para encontrá-las."
            : "Comentários, ligações, cotações e mudanças de status aparecem aqui."}
        </EmptyDescription>
      </EmptyHeader>
      {onClearFilter && (
        <EmptyContent>
          <Button type="button" variant="outline" onClick={onClearFilter} className="max-lg:h-11">
            Ver todas as atividades
          </Button>
        </EmptyContent>
      )}
    </Empty>
  )
}
