"use client"

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react"
import { ArrowRight, Crown, OctagonAlert, TriangleAlert } from "lucide-react"
import { toast } from "@/components/smoothui/toast"
import { toastUserError, toUserToastMessage } from "@/lib/ui/to-user-toast-message"
import { Alert, AlertDescription, AlertTitle } from "@/components/reui/alert"
import { Button } from "@/components/reui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/reui/dialog"
import { Input } from "@/components/reui/input"
import { Label } from "@/components/reui/label"
import { Skeleton } from "@/components/reui/skeleton"
import type {
  BackofficeClientTeamMember,
  BackofficeMasterTransferPerson,
  BackofficeMasterTransferPreview,
} from "../context/BackofficeClientDetailsTypes"
import type { IBackofficeClientDetailsService } from "../services/IBackofficeClientDetailsService"

interface BackofficeMasterTransferDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  masterId: string
  member: BackofficeClientTeamMember | null
  service: IBackofficeClientDetailsService
  onTransferred: (newMasterId: string) => void
}

const SUBSCRIPTION_STATUS_LABELS: Record<string, string> = {
  trial: "Em teste",
  active: "Ativa",
  past_due: "Vencida",
  suspended: "Suspensa",
  canceled: "Cancelada",
}

const USER_TYPE_LABELS: Record<string, string> = {
  member_pro: "Member PRO",
  common: "Comum",
  associate: "Associado",
}

const countLabel = (count: number, singular: string, plural: string) =>
  `${count.toLocaleString("pt-BR")} ${count === 1 ? singular : plural}`

function normalizeEmail(value: string) {
  return value.trim().toLowerCase()
}

function PersonBlock({ label, person }: { label: string; person: BackofficeMasterTransferPerson }) {
  return (
    <div className="min-w-0 flex-1">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="truncate text-sm font-medium text-foreground" title={person.name}>
        {person.name}
      </p>
      <p className="truncate text-xs text-muted-foreground" title={person.email}>
        {person.email}
      </p>
    </div>
  )
}

function TransferSummary({ preview }: { preview: BackofficeMasterTransferPreview }) {
  const rows: Array<[string, string]> = [
    ["Times", countLabel(preview.teamCount, "time", "times")],
    ["Leads", countLabel(preview.leadCount, "lead", "leads")],
    ["Operadores", countLabel(preview.operatorCount, "operador", "operadores")],
    [
      "Assinatura",
      preview.subscriptionStatus
        ? (SUBSCRIPTION_STATUS_LABELS[preview.subscriptionStatus] ?? preview.subscriptionStatus)
        : "Sem assinatura",
    ],
    [
      "Tipo de usuário",
      preview.userTypeSlug ? (USER_TYPE_LABELS[preview.userTypeSlug] ?? preview.userTypeSlug) : "Sem tipo definido",
    ],
    ["Liberações ativas", countLabel(preview.featureGrantCount, "liberação", "liberações")],
  ]

  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
      {rows.map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="text-right font-medium tabular-nums text-foreground">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

function PreviewSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true" aria-label="Carregando a prévia da troca">
      <Skeleton className="h-14 w-full" />
      <div className="flex flex-col gap-2">
        {Array.from({ length: 6 }, (_, index) => (
          <Skeleton key={index} className="h-4 w-full" />
        ))}
      </div>
    </div>
  )
}

export function BackofficeMasterTransferDialog({
  open,
  onOpenChange,
  masterId,
  member,
  service,
  onTransferred,
}: BackofficeMasterTransferDialogProps) {
  const [preview, setPreview] = useState<BackofficeMasterTransferPreview | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [confirmEmail, setConfirmEmail] = useState("")
  const [isTransferring, setIsTransferring] = useState(false)
  const inFlight = useRef(false)
  // Só a prévia do pedido mais recente entra: uma resposta lenta não sobrescreve a do membro atual.
  const latestRequest = useRef(0)
  const memberId = member?.id ?? null

  const loadPreview = useCallback(async () => {
    if (!memberId) return
    const requestId = ++latestRequest.current
    setIsLoading(true)
    setLoadError(null)
    setPreview(null)
    try {
      const result = await service.getMasterTransferPreview(masterId, memberId)
      if (requestId === latestRequest.current) setPreview(result)
    } catch (error) {
      if (requestId === latestRequest.current) setLoadError(toUserToastMessage(error))
    } finally {
      if (requestId === latestRequest.current) setIsLoading(false)
    }
  }, [masterId, memberId, service])

  useEffect(() => {
    if (open) {
      void loadPreview()
      return
    }
    latestRequest.current += 1
    setIsLoading(false)
    setPreview(null)
    setLoadError(null)
    setConfirmEmail("")
    setIsTransferring(false)
    inFlight.current = false
  }, [open, loadPreview])

  if (!member) return null

  const canTransfer = Boolean(preview && !preview.blockedReason)
  const emailMatches = preview ? normalizeEmail(confirmEmail) === normalizeEmail(preview.to.email) : false
  const showMismatch = confirmEmail.trim().length > 0 && !emailMatches

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!preview || !canTransfer || !emailMatches || inFlight.current) return

    inFlight.current = true
    setIsTransferring(true)
    try {
      const result = await service.transferMaster({
        masterId,
        newMasterId: preview.to.id,
        confirmEmail,
      })
      toast.success(`${preview.to.name} agora é o master da conta.`)
      onOpenChange(false)
      onTransferred(result.newMasterId)
    } catch (error) {
      toastUserError(error)
      setIsTransferring(false)
      inFlight.current = false
    }
  }

  return (
    <Dialog open={open} onOpenChange={isTransferring ? undefined : onOpenChange}>
      <DialogContent className="flex max-h-[90vh] flex-col sm:max-w-lg">
        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col gap-4">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Crown className="size-5 text-primary" aria-hidden="true" />
              Tornar master da conta
            </DialogTitle>
            <DialogDescription>
              A conta inteira passa para {member.fullName || member.email}. O master atual continua no time como
              manager.
            </DialogDescription>
          </DialogHeader>

          <div className="-mr-1 flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto pr-1">
            {isLoading ? <PreviewSkeleton /> : null}

            {!isLoading && loadError ? (
              <Alert variant="destructive">
                <OctagonAlert aria-hidden="true" />
                <AlertTitle>Não foi possível carregar a prévia</AlertTitle>
                <AlertDescription className="flex flex-col items-start gap-2">
                  <span>{loadError}</span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="max-sm:min-h-11"
                    onClick={() => void loadPreview()}
                  >
                    Tentar novamente
                  </Button>
                </AlertDescription>
              </Alert>
            ) : null}

            {!isLoading && preview ? (
              <>
                {/* O motivo do bloqueio vem primeiro: no celular o resumo empurraria o aviso para fora da tela. */}
                {preview.blockedReason ? (
                  <Alert variant="destructive">
                    <OctagonAlert aria-hidden="true" />
                    <AlertTitle>Não é possível trocar o master</AlertTitle>
                    <AlertDescription>{preview.blockedReason}</AlertDescription>
                  </Alert>
                ) : null}

                <div className="flex flex-col gap-3 rounded-lg border bg-muted/40 p-3 sm:flex-row sm:items-center">
                  <PersonBlock label="Master atual" person={preview.from} />
                  <ArrowRight
                    className="size-4 shrink-0 rotate-90 self-center text-muted-foreground sm:rotate-0"
                    aria-hidden="true"
                  />
                  <PersonBlock label="Novo master" person={preview.to} />
                </div>

                <div className="flex flex-col gap-2">
                  <p className="text-sm font-medium text-foreground">Passa para o novo master</p>
                  <TransferSummary preview={preview} />
                  <p className="text-xs text-muted-foreground">
                    Ficam com {preview.from.name}: os dados do provedor de pagamento e o histórico da conta.
                  </p>
                </div>

                {preview.blockedReason ? null : (
                  <>
                    <Alert className="border-warning/50 [&>svg]:text-warning">
                      <TriangleAlert aria-hidden="true" />
                      <AlertTitle>Não há desfazer automático</AlertTitle>
                      <AlertDescription>
                        Para voltar, faça a troca no sentido inverso pelo menu de {preview.from.name}.
                      </AlertDescription>
                    </Alert>

                    <div className="flex flex-col gap-2">
                      <Label htmlFor="master-transfer-confirm-email" className="leading-snug">
                        <span>
                          Digite <span className="break-all font-semibold text-foreground">{preview.to.email}</span>{" "}
                          para confirmar
                        </span>
                      </Label>
                      <Input
                        id="master-transfer-confirm-email"
                        type="email"
                        inputMode="email"
                        autoComplete="off"
                        autoFocus
                        value={confirmEmail}
                        onChange={(event) => setConfirmEmail(event.target.value)}
                        disabled={isTransferring}
                        aria-describedby="master-transfer-confirm-hint"
                        aria-invalid={showMismatch || undefined}
                        className="min-h-11"
                      />
                      <p
                        id="master-transfer-confirm-hint"
                        className={showMismatch ? "text-xs text-destructive" : "text-xs text-muted-foreground"}
                        aria-live="polite"
                      >
                        {showMismatch
                          ? "O e-mail digitado não confere com o do novo master."
                          : "O botão libera quando o e-mail conferir."}
                      </p>
                    </div>
                  </>
                )}
              </>
            ) : null}
          </div>

          <DialogFooter className="gap-2 max-sm:flex-col-reverse">
            <Button
              type="button"
              variant="outline"
              className="min-h-11 sm:min-h-9"
              onClick={() => onOpenChange(false)}
              disabled={isTransferring}
            >
              {canTransfer ? "Cancelar" : "Fechar"}
            </Button>
            {canTransfer ? (
              <Button type="submit" className="min-h-11 sm:min-h-9" disabled={!emailMatches || isTransferring}>
                {isTransferring ? "Trocando master..." : "Tornar master"}
              </Button>
            ) : null}
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
