import { cn } from "@/lib/utils"

interface AvatarMessageCountProps {
  count: number
  className?: string
}

/**
 * Contador de mensagens não lidas no canto do avatar (padrão ReUI c-avatar-34).
 * Use dentro de `<Avatar className="relative">`; some quando não há mensagens.
 */
export function AvatarMessageCount({ count, className }: AvatarMessageCountProps) {
  if (count <= 0) return null

  return (
    <span
      role="img"
      aria-label={`${count} ${count === 1 ? "mensagem não lida" : "mensagens não lidas"}`}
      className={cn(
        "absolute -top-2 -right-2 z-10 flex size-5 items-center justify-center rounded-full border-2 border-background bg-semantic-danger text-[11px] font-medium tabular-nums text-semantic-danger-foreground",
        className,
      )}
    >
      {count > 9 ? "9+" : count}
    </span>
  )
}
