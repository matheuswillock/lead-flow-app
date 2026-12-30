import type { LucideIcon } from "lucide-react"
import { CircleCheck, Info, Wallet } from "lucide-react"
import { cn } from "@/lib/utils"
import type { DirectorySeats } from "@/lib/teams/team-directory"
import { formatMoney, plural } from "../utils/directoryFormat"

type NoteTone = "neutral" | "success" | "warning"

const TONES: Record<NoteTone, { icon: LucideIcon; className: string }> = {
  neutral: { icon: Info, className: "border-border bg-muted text-foreground" },
  success: { icon: CircleCheck, className: "border-semantic-success-border bg-semantic-success-surface text-foreground" },
  warning: { icon: Wallet, className: "border-semantic-warning-border bg-semantic-warning-surface text-foreground" },
}

export function DirectoryNote({ tone = "neutral", children }: { tone?: NoteTone; children: React.ReactNode }) {
  const { icon: Icon, className } = TONES[tone]
  return (
    <div role="note" className={cn("flex items-start gap-3 rounded-lg border px-4 py-3 text-sm", className)}>
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <p className="min-w-0">{children}</p>
    </div>
  )
}

const EMAIL_NOW = "Sem cobrança adicional: o e-mail para criar a senha sai na hora."

/** Avisa se criar a pessoa gera cobrança, antes de o gestor confirmar. */
export function SeatNote({ seats, isMaster }: { seats: DirectorySeats; isMaster: boolean }) {
  if (seats.free === null) return <DirectoryNote tone="success">{EMAIL_NOW}</DirectoryNote>
  if (seats.free > 0) {
    return (
      <DirectoryNote tone="success">
        Há {plural(seats.free, "vaga disponível", "vagas disponíveis")} no plano. {EMAIL_NOW}
      </DirectoryNote>
    )
  }
  if (!isMaster || seats.userMonthlyPrice === null) {
    return (
      <DirectoryNote tone="warning">
        Todas as vagas do plano estão em uso. O pagamento vai para o master, e o acesso é liberado depois que ele pagar.
      </DirectoryNote>
    )
  }
  return (
    <DirectoryNote tone="warning">
      Todas as vagas do plano estão em uso. Será criada uma cobrança de {formatMoney(seats.userMonthlyPrice)}/mês, e o
      acesso é liberado depois do pagamento.
    </DirectoryNote>
  )
}

export function TeamPriceNote({ seats, isMaster }: { seats: DirectorySeats; isMaster: boolean }) {
  if (seats.hasFreeTeam) {
    return <DirectoryNote tone="success">O plano ainda tem um time disponível. Sem cobrança adicional.</DirectoryNote>
  }
  if (!isMaster || seats.teamMonthlyPrice === null) {
    return (
      <DirectoryNote tone="warning">
        Um time novo tem custo mensal. O pagamento vai para o master, e o time é liberado depois que ele pagar.
      </DirectoryNote>
    )
  }
  return (
    <DirectoryNote tone="warning">
      Um time novo adiciona {formatMoney(seats.teamMonthlyPrice)}/mês e é liberado depois do pagamento.
    </DirectoryNote>
  )
}
