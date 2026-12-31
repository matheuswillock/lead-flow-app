import { Button } from "@/components/reui/button"
import { Skeleton } from "@/components/reui/skeleton"
import type { TeamResource } from "../../context/useTeamSettings"

type SettingsSectionProps = { title: string; description?: string; action?: React.ReactNode; children: React.ReactNode }

export function SettingsSection({ title, description, action, children }: SettingsSectionProps) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-1 basis-60 flex-col gap-1">
          <h3 className="text-sm font-semibold">{title}</h3>
          {description && <p className="text-sm text-muted-foreground">{description}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  )
}

/** Carregando e erro iguais em todas as abas. Sem os dados, a seção não abre: gravar em cima apagaria o que existe. */
export function ResourceState({ resource, label }: { resource: Pick<TeamResource<unknown>, "error" | "reload">; label: string }) {
  if (resource.error) {
    return (
      <div role="alert" className="flex flex-col items-start gap-3 text-sm">
        <p>{resource.error}</p>
        <Button type="button" variant="outline" onClick={() => void resource.reload()}>
          Tentar de novo
        </Button>
      </div>
    )
  }
  return (
    <div role="status" aria-label={label} className="flex flex-col gap-3">
      <Skeleton className="h-5 w-40" />
      <Skeleton className="h-11 w-full" />
      <Skeleton className="h-11 w-full" />
      <Skeleton className="h-11 w-full" />
    </div>
  )
}
