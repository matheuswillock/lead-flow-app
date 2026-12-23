"use client"

import { PauseCircle } from "lucide-react"

export type DeletedLeadsPauseNoticeProps = {
  /** Horário de liberação já formatado (HH:mm, São Paulo). Quando nulo, o aviso não aparece. */
  untilLabel: string | null
}

/** Aviso de exclusões pausadas no time. Só aparece enquanto a pausa estiver valendo. */
export function DeletedLeadsPauseNotice({ untilLabel }: DeletedLeadsPauseNoticeProps) {
  if (!untilLabel) return null

  return (
    <div
      role="status"
      className="flex items-start gap-2 rounded-lg border border-semantic-warning-border bg-semantic-warning-surface p-3 text-sm"
    >
      <PauseCircle aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-semantic-warning" />
      <p>Exclusões pausadas até {untilLabel}. A exclusão definitiva fica indisponível até lá.</p>
    </div>
  )
}
