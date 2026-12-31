import { SearchX } from "lucide-react"
import { Button } from "@/components/reui/button"
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/reui/empty"

export function NoResults({ title, onClear }: { title: string; onClear: () => void }) {
  return (
    <Empty>
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <SearchX />
        </EmptyMedia>
        <EmptyTitle>{title}</EmptyTitle>
        <EmptyDescription>Ajuste a busca ou os filtros para ver mais resultados.</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button type="button" variant="outline" onClick={onClear}>
          Limpar busca e filtros
        </Button>
      </EmptyContent>
    </Empty>
  )
}
