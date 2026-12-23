import type { ReactNode } from "react"
import { cn } from "@/lib/utils"
import { EMPTY_TEXT } from "./deletedLeadText"

/** Campo só leitura com a mesma caixa dos campos do CRM. É texto, não formulário: não recebe foco nem edição. */
export function CardField({ label, value, wide = false }: { label: string; value: ReactNode; wide?: boolean }) {
  const empty = value === null || value === undefined || value === ""
  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", wide && "sm:col-span-2")}>
      <dt className="text-sm font-medium">{label}</dt>
      <dd className="flex min-h-10 items-center rounded-md border border-border bg-muted/30 px-3 py-2 text-sm">
        <span className={cn("min-w-0 whitespace-pre-line [overflow-wrap:anywhere]", empty && "text-muted-foreground")}>
          {empty ? EMPTY_TEXT : value}
        </span>
      </dd>
    </div>
  )
}

export function CardFieldGrid({ children }: { children: ReactNode }) {
  return <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">{children}</dl>
}

export function CardSection({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3 border-t border-border pt-4 first:border-t-0 first:pt-0">
      <div className="flex flex-col gap-0.5">
        <h3 className="text-sm font-semibold">{title}</h3>
        {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
      </div>
      {children}
    </section>
  )
}

export function CardEmpty({ children }: { children: ReactNode }) {
  return <p className="rounded-md border border-dashed border-border p-4 text-sm text-muted-foreground">{children}</p>
}
