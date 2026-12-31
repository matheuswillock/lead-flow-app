"use client"

import { useState } from "react"
import { Mail } from "lucide-react"
import { Button } from "@/components/reui/button"
import {
  ACCESS_EMAIL_KIND_LABEL,
  describeAccessEmailStatus,
  type TeamMemberAccessHistory,
} from "@/lib/team-member-access/access-history"
import type { DirectoryUser } from "@/lib/teams/team-directory"
import { useTeamDirectory } from "../context/TeamDirectoryContext"
import { formatDateTime } from "../utils/directoryFormat"
import { ToneBadge } from "./StatusBadges"

function EmailHistory({ history }: { history: TeamMemberAccessHistory }) {
  if (history.emails.length === 0) {
    return <p className="text-sm text-muted-foreground">Nenhum e-mail de acesso enviado até agora.</p>
  }
  return (
    <ul className="flex flex-col divide-y rounded-lg border">
      {history.emails.map((email) => {
        const status = describeAccessEmailStatus(email.status)
        return (
          <li key={email.id} className="flex flex-col gap-1 px-3 py-2.5 text-sm">
            <span className="flex flex-wrap items-center justify-between gap-2">
              <span>
                {ACCESS_EMAIL_KIND_LABEL[email.category]} · {formatDateTime(email.createdAt)}
              </span>
              <ToneBadge tone={status.tone}>{status.label}</ToneBadge>
            </span>
            {status.hint && <span className="text-muted-foreground">{status.hint}</span>}
          </li>
        )
      })}
    </ul>
  )
}

/** Resolve o "não recebi o e-mail" sem sair da edição: situação do último envio, histórico e reenvio. */
export function AccessEmailSection({ user }: { user: DirectoryUser }) {
  const { accessByUserId, accessState, getAccessHistory, isSaving, resendAccess } = useTeamDirectory()
  const [history, setHistory] = useState<TeamMemberAccessHistory | null>(null)
  const [historyError, setHistoryError] = useState<string | null>(null)
  const [isLoadingHistory, setIsLoadingHistory] = useState(false)
  const lastEmail = accessByUserId.get(user.id)?.lastEmail

  const loadHistory = async () => {
    if (isLoadingHistory) return
    setIsLoadingHistory(true)
    setHistoryError(null)
    const response = await getAccessHistory(user)
    if (response.ok) setHistory(response.data)
    else setHistoryError(response.message)
    setIsLoadingHistory(false)
  }

  const resend = async () => {
    const wasSent = await resendAccess(user)
    if (wasSent && history) await loadHistory()
  }

  const describeLast = () => {
    if (lastEmail) {
      return `Último envio em ${formatDateTime(lastEmail.createdAt)} · ${describeAccessEmailStatus(lastEmail.status).label}`
    }
    if (accessState === "loading") return "Carregando os envios…"
    return accessState === "ready" ? "Nenhum e-mail de acesso enviado até agora." : "Não foi possível ver o último envio."
  }

  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h3 className="text-sm font-semibold">E-mails de acesso</h3>
        <p className="text-sm text-muted-foreground">{describeLast()}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" onClick={resend} disabled={isSaving}>
          <Mail data-icon="inline-start" />
          Reenviar acesso
        </Button>
        {!history && (
          <Button type="button" variant="ghost" onClick={loadHistory} disabled={isLoadingHistory}>
            {isLoadingHistory ? "Carregando…" : "Ver histórico"}
          </Button>
        )}
      </div>
      {historyError && (
        <p role="alert" className="text-sm text-destructive">
          {historyError}
        </p>
      )}
      {history && <EmailHistory history={history} />}
    </section>
  )
}
