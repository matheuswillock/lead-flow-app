"use client"

import Link from "next/link"
import { ClipboardCheck, UserPlus } from "lucide-react"
import { ReadOnlyActionGuard } from "@/app/[supabaseId]/components/ReadOnlyActionGuard"
import { Button } from "@/components/reui/button"
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/reui/empty"
import { maskPhone } from "@/lib/masks"
import type {
  DirectoryPayment,
  DirectoryRequest,
  RegistrationConflict,
  TeamDirectory,
} from "@/lib/teams/team-directory"
import { useTeamDirectory } from "../context/TeamDirectoryContext"
import { formatElapsed, formatMoney } from "../utils/directoryFormat"
import { ToneBadge } from "./StatusBadges"
import { PersonAvatar } from "./UserBadges"

const CONFLICTS: Record<RegistrationConflict, { badge: string; hint: string }> = {
  member: { badge: "Já está na equipe", hint: "Para mudar o time, edite o usuário." },
  former_member: {
    badge: "Já foi da equipe",
    hint: "Para voltar, abra o time em Times › Membros e use Trazer de volta.",
  },
  awaiting_payment: { badge: "Já aprovado", hint: "Falta só o pagamento, na lista abaixo." },
  other: { badge: "E-mail em uso", hint: "Este e-mail já tem cadastro no Corretor Studio. Peça outro e-mail." },
}

function PendingRow({ name, badge, lines, actions }: {
  name: string
  badge?: React.ReactNode
  lines: string[]
  actions: React.ReactNode
}) {
  return (
    <li className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <PersonAvatar name={name} />
        <div className="flex min-w-0 flex-col gap-0.5 text-sm">
          <span className="flex flex-wrap items-center gap-2 font-medium">
            <span className="min-w-0 break-words">{name}</span>
            {badge}
          </span>
          {lines.map((line) => (
            <span key={line} className="text-muted-foreground [overflow-wrap:anywhere]">
              {line}
            </span>
          ))}
        </div>
      </div>
      <div className="flex shrink-0 gap-2 max-sm:pl-13">{actions}</div>
    </li>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-base font-semibold">{title}</h2>
      <div className="overflow-hidden rounded-xl border bg-card">{children}</div>
    </section>
  )
}

type PendingTabProps = {
  directory: TeamDirectory
  onReview: (request: DirectoryRequest) => void
  onCreateUser: () => void
  onCancelPayment: (payment: DirectoryPayment) => void
}

function RequestRow({ request, teamName, onReview }: { request: DirectoryRequest; teamName: string; onReview: () => void }) {
  const { isSaving, rejectRequest } = useTeamDirectory()
  const conflict = request.conflict ? CONFLICTS[request.conflict] : null
  return (
    <PendingRow
      name={request.name}
      badge={conflict && <ToneBadge tone="warning">{conflict.badge}</ToneBadge>}
      lines={[
        request.email,
        maskPhone(request.phone),
        `${teamName} · ${formatElapsed(request.createdAt, new Date())}`,
        ...(conflict ? [conflict.hint] : []),
      ]}
      actions={
        conflict ? (
          <Button
            type="button"
            variant="outline"
            disabled={isSaving}
            aria-label={`Descartar o cadastro de ${request.name}`}
            onClick={() => rejectRequest(request.id)}
          >
            Descartar
          </Button>
        ) : (
          <Button type="button" variant="outline" aria-label={`Conferir o cadastro de ${request.name}`} onClick={onReview}>
            Conferir
          </Button>
        )
      }
    />
  )
}

function describePayment(payment: DirectoryPayment, isMaster: boolean): string {
  const when = formatElapsed(payment.createdAt, new Date())
  if (!isMaster) return `Enviado ao master para pagamento · ${when}`
  return payment.monthlyPrice === null ? when : `${formatMoney(payment.monthlyPrice)}/mês · ${when}`
}

function PaymentRow({ payment, isMaster, onCancel }: { payment: DirectoryPayment; isMaster: boolean; onCancel: () => void }) {
  return (
    <PendingRow
      name={payment.name}
      badge={
        <>
          <ToneBadge tone="neutral">{payment.kind === "user" ? "Usuário" : "Time"}</ToneBadge>
          {payment.hasFailed && <ToneBadge tone="danger">Pagamento não concluído</ToneBadge>}
        </>
      }
      lines={[describePayment(payment, isMaster)]}
      actions={
        <>
          {payment.canCancel && (
            <Button type="button" variant="ghost" aria-label={`Cancelar ${payment.name}`} onClick={onCancel}>
              Cancelar
            </Button>
          )}
          {payment.checkoutPath && (
            <Button asChild variant="outline">
              <Link href={payment.checkoutPath} aria-label={`Pagar ${payment.name}`}>
                Pagar
              </Link>
            </Button>
          )}
        </>
      }
    />
  )
}

export function PendingTab({ directory, onReview, onCreateUser, onCancelPayment }: PendingTabProps) {
  const { payments, requests, teams, viewer } = directory
  if (requests.length === 0 && payments.length === 0) {
    return <NoPending onCreateUser={viewer.canManageUsers ? onCreateUser : undefined} />
  }
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-8">
      {requests.length > 0 && (
        <Section title="Aguardando aprovação">
          <ul className="divide-y">
            {requests.map((request) => (
              <RequestRow
                key={request.id}
                request={request}
                teamName={teams.find((team) => team.id === request.teamId)?.name ?? "Time"}
                onReview={() => onReview(request)}
              />
            ))}
          </ul>
        </Section>
      )}
      {payments.length > 0 && (
        <Section title="Aguardando pagamento">
          <ul className="divide-y">
            {payments.map((payment) => (
              <PaymentRow
                key={payment.id}
                payment={payment}
                isMaster={viewer.isMaster}
                onCancel={() => onCancelPayment(payment)}
              />
            ))}
          </ul>
        </Section>
      )}
    </div>
  )
}

function NoPending({ onCreateUser }: { onCreateUser?: () => void }) {
  return (
    <Empty className="min-h-80">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <ClipboardCheck />
        </EmptyMedia>
        <EmptyTitle>Nenhuma pendência</EmptyTitle>
        <EmptyDescription>Cadastros para aprovar e pagamentos em aberto aparecem aqui.</EmptyDescription>
      </EmptyHeader>
      {onCreateUser && (
        <EmptyContent>
          <ReadOnlyActionGuard>
            <Button type="button" onClick={onCreateUser}>
              <UserPlus data-icon="inline-start" />
              Adicionar usuário
            </Button>
          </ReadOnlyActionGuard>
        </EmptyContent>
      )}
    </Empty>
  )
}
