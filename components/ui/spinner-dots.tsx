import { cn } from "@/lib/utils"

// Três pontos saltitantes (reui c-spinner-10). Usa currentColor para
// funcionar sobre o fundo primário do botão, onde bg-primary sumiria.
function SpinnerDots({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      role="status"
      aria-label="Carregando"
      className={cn("flex items-center justify-center gap-1.5", className)}
      {...props}
    >
      <span className="size-2 animate-bounce rounded-full bg-current [animation-delay:-0.3s]" />
      <span className="size-2 animate-bounce rounded-full bg-current [animation-delay:-0.15s]" />
      <span className="size-2 animate-bounce rounded-full bg-current" />
    </div>
  )
}

export { SpinnerDots }
