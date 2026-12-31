import { TabsList, TabsTrigger } from "@/components/reui/tabs"
import { cn } from "@/lib/utils"

/** Abas do RE UI com a selecionada marcada pela linha na cor principal. No celular a fila rola para o lado. */
export function UnderlineTabsList({ className, ...props }: React.ComponentProps<typeof TabsList>) {
  return (
    <TabsList
      className={cn(
        "h-auto w-full justify-start gap-1 overflow-x-auto overflow-y-hidden rounded-none border-b bg-transparent p-0 [scrollbar-width:none]",
        className
      )}
      {...props}
    />
  )
}

export function UnderlineTabsTrigger({ className, ...props }: React.ComponentProps<typeof TabsTrigger>) {
  return (
    <TabsTrigger
      className={cn(
        "min-h-11 shrink-0 gap-2 rounded-none border-b-2 border-transparent px-3 text-muted-foreground max-sm:gap-1.5 max-sm:px-2 transition-colors hover:text-foreground focus-visible:ring-inset focus-visible:ring-offset-0 data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:font-semibold data-[state=active]:text-foreground data-[state=active]:shadow-none",
        className
      )}
      {...props}
    />
  )
}
