import { cn } from "@/lib/utils"

// Cor portada do primitivo legado (components/ui/skeleton.tsx) para manter a aparência das telas.
function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton"
      className={cn("bg-foreground/10 animate-pulse rounded-md", className)}
      {...props}
    />
  )
}

export { Skeleton }
