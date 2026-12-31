"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { Calendar, CheckCircle2, MessageSquare, PhoneCall, Search, UserPlus } from "lucide-react"
import { Badge } from "@/components/reui/badge"
import { Button } from "@/components/reui/button"
import { Field, FieldGroup, FieldLabel } from "@/components/reui/field"
import { Input } from "@/components/reui/input"
import { Textarea } from "@/components/reui/textarea"
import ButtonCopy from "@/components/smoothui/button-copy"
import { useDialerOperatorContext } from "../context/DialerOperatorContext"

function supportsSchedule(name: string, allowSchedule?: boolean): boolean {
  if (allowSchedule !== undefined) return allowSchedule
  return /retorn|n[aã]o pode falar|momento|ligar depois|callback|agend/i.test(name)
}

export function DialerOperatorLeadWorkspace() {
  const {
    status,
    session,
    matchedLead,
    isLoadingLead,
    isSubmitting,
    keepManualModeOnFinish,
    qualifications,
    activeCallPhone,
    lookupLeadByPhone,
    saveLead,
    qualifyCall,
  } = useDialerOperatorContext()

  const [phoneInput, setPhoneInput] = useState("")
  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [notes, setNotes] = useState("")
  const [qualSearch, setQualSearch] = useState("")
  const [showObs, setShowObs] = useState(false)
  const [qualificationNote, setQualificationNote] = useState("")
  const [expandedScheduleId, setExpandedScheduleId] = useState<number | null>(null)
  const [scheduleAt, setScheduleAt] = useState("")
  const [schedulePhone, setSchedulePhone] = useState("")

  const autoLookedUpRef = useRef<string | null>(null)

  useEffect(() => {
    if (activeCallPhone && !phoneInput) {
      setPhoneInput(activeCallPhone)
    }
  }, [activeCallPhone, phoneInput])

  useEffect(() => {
    const targetPhone = (activeCallPhone || phoneInput).replace(/\D/g, "")
    if (
      (status?.state === "on_call" || status?.state === "acw") &&
      targetPhone.length >= 8 &&
      autoLookedUpRef.current !== targetPhone
    ) {
      autoLookedUpRef.current = targetPhone
      void lookupLeadByPhone(targetPhone)
    }
  }, [activeCallPhone, lookupLeadByPhone, phoneInput, status?.state])

  useEffect(() => {
    if (matchedLead) {
      setName(matchedLead.name)
      setEmail(matchedLead.email ?? "")
      setNotes(matchedLead.notes ?? "")
      if (matchedLead.phone) setPhoneInput(matchedLead.phone)
    }
  }, [matchedLead])

  const callId = status?.callId ?? status?.callSid ?? ""
  const currentCampaign =
    session?.campaigns?.find((c) => c.id === status?.campaignId) ?? null
  const isManualCall = status?.state === "manual" || keepManualModeOnFinish

  const filteredQualifications = useMemo(() => {
    const query = qualSearch.trim().toLowerCase()
    if (!query) return qualifications
    return qualifications.filter((q) => q.name.toLowerCase().includes(query))
  }, [qualSearch, qualifications])

  const handleSaveLead = async (e: React.FormEvent) => {
    e.preventDefault()
    await saveLead({
      leadId: matchedLead?.id ?? null,
      name,
      phone: phoneInput,
      email: email || null,
      notes: notes || null,
    })
  }

  const handleSelectQualification = async (qId: number, hasSchedule: boolean) => {
    if (!callId) return
    if (hasSchedule) {
      setExpandedScheduleId((prev) => (prev === qId ? null : qId))
      return
    }
    await qualifyCall({
      callId,
      qualificationId: qId,
      note: qualificationNote || undefined,
      isManual: isManualCall,
    })
  }

  const handleScheduleQualify = async (qId: number) => {
    if (!callId) return
    await qualifyCall({
      callId,
      qualificationId: qId,
      note: qualificationNote || undefined,
      scheduleAt: scheduleAt || undefined,
      schedulePhone: schedulePhone || undefined,
      isManual: isManualCall,
    })
    setExpandedScheduleId(null)
  }

  return (
    <div className="grid gap-6 divide-y divide-border lg:h-[calc(100vh-300px)] lg:min-h-[420px] lg:grid-cols-12 lg:gap-0 lg:divide-x lg:divide-y-0">
      {/* Coluna Esquerda: Dados da chamada / contato */}
      <section className="flex flex-col gap-4 pb-6 lg:col-span-3 lg:h-full lg:overflow-y-auto lg:pr-6 lg:pb-0">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <PhoneCall className="size-4 text-primary" />
            <h2 className="text-base font-semibold">
              {isManualCall ? "Ligação Manual" : "Ligação Discador"}
            </h2>
          </div>
        </div>

        <div className="flex flex-col divide-y divide-border rounded-xl border border-border bg-card px-3">
          <div className="flex items-center justify-between py-2.5 text-xs">
            <div>
              <div className="text-muted-foreground">Protocolo</div>
              <div className="font-medium tabular-nums">{callId || "—"}</div>
            </div>
            {callId && (
              <ButtonCopy
                size="compact"
                label="Copiar protocolo"
                onCopy={() => navigator.clipboard.writeText(callId)}
              />
            )}
          </div>

          <div className="py-2.5 text-xs">
            <div className="text-muted-foreground">Campanha</div>
            <div className="font-medium">{currentCampaign?.name ?? "—"}</div>
          </div>

          <div className="py-2.5 text-xs">
            <div className="text-muted-foreground">Início da ligação</div>
            <div className="font-medium tabular-nums">
              {status?.startedAt
                ? new Date(status.startedAt).toLocaleString("pt-BR")
                : "Agora"}
            </div>
          </div>
        </div>

        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="dialer-contact-phone">Telefone</FieldLabel>
            <div className="flex items-center gap-2">
              <Input
                id="dialer-contact-phone"
                value={phoneInput}
                onChange={(e) => setPhoneInput(e.target.value)}
                placeholder="5511999998888"
                className="min-h-11"
              />
              {phoneInput && (
                <ButtonCopy
                  size="compact"
                  label="Copiar telefone"
                  onCopy={() => navigator.clipboard.writeText(phoneInput)}
                />
              )}
            </div>
          </Field>
        </FieldGroup>

        <Button
          type="button"
          variant="outline"
          className="min-h-11"
          disabled={isLoadingLead || phoneInput.replace(/\D/g, "").length < 8}
          onClick={() => void lookupLeadByPhone(phoneInput)}
        >
          {isLoadingLead ? "Buscando..." : "Buscar lead pelo telefone"}
        </Button>

        {keepManualModeOnFinish && (
          <p className="text-xs text-muted-foreground">
            Modo manual fixado para atendimento originado no card do lead.
          </p>
        )}
      </section>

      {/* Coluna Central: Ficha do Lead no Studio */}
      <section className="flex flex-col gap-4 py-6 lg:col-span-5 lg:h-full lg:overflow-y-auto lg:px-6 lg:py-0">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <UserPlus className="size-4 text-primary" />
            <h2 className="text-base font-semibold">
              {matchedLead ? "Lead já cadastrado na pipeline" : "Cadastrar lead atendido"}
            </h2>
          </div>
          {matchedLead ? (
            <Badge variant="info-light" className="text-info">
              Já passou pela pipeline{matchedLead.status ? ` · ${matchedLead.status}` : ""}
            </Badge>
          ) : null}
        </div>

        <form onSubmit={handleSaveLead} className="flex flex-col gap-4">
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="dialer-lead-name">Nome completo</FieldLabel>
              <Input
                id="dialer-lead-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Nome do contato"
                className="min-h-11"
                required
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="dialer-lead-email">E-mail</FieldLabel>
              <Input
                id="dialer-lead-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="email@exemplo.com"
                className="min-h-11"
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="dialer-lead-notes">Observações do atendimento</FieldLabel>
              <Textarea
                id="dialer-lead-notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Anotações registradas durante a ligação..."
                rows={4}
              />
            </Field>
          </FieldGroup>

          <Button
            type="submit"
            className="min-h-11"
            disabled={isSubmitting || !name.trim() || !phoneInput.trim()}
          >
            {matchedLead ? "Atualizar lead no CRM" : "Salvar novo lead no CRM"}
          </Button>
        </form>
      </section>

      {/* Coluna Direita: Qualificação clicável */}
      <section className="flex flex-col gap-3 pt-6 lg:col-span-4 lg:h-full lg:overflow-y-auto lg:pl-6 lg:pt-0">
        <div className="flex items-center gap-2">
          <CheckCircle2 className="size-4 text-primary" />
          <h2 className="text-base font-semibold">Qualificação</h2>
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={qualSearch}
            onChange={(e) => setQualSearch(e.target.value)}
            placeholder="Pesquisar qualificação"
            className="min-h-10 pl-9"
          />
        </div>

        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="justify-start gap-2 text-xs"
          onClick={() => setShowObs((prev) => !prev)}
        >
          <MessageSquare className="size-3.5" />
          Observações
        </Button>

        {showObs && (
          <Textarea
            value={qualificationNote}
            onChange={(e) => setQualificationNote(e.target.value)}
            placeholder="Observação da qualificação"
            rows={3}
          />
        )}

        <div className="flex min-h-0 flex-1 flex-col divide-y divide-border overflow-auto rounded-xl border border-border bg-card">
          {filteredQualifications.length === 0 ? (
            <div className="p-4 text-center text-xs text-muted-foreground">
              {qualifications.length === 0
                ? "A discadora ainda não enviou as qualificações da campanha."
                : "Nenhuma qualificação encontrada."}
            </div>
          ) : (
            filteredQualifications.map((q) => {
              const hasSchedule = supportsSchedule(q.name, q.allowSchedule)
              const isExpanded = expandedScheduleId === q.id
              return (
                <div key={q.id} className="flex flex-col">
                  <button
                    type="button"
                    disabled={isSubmitting || !callId}
                    onClick={() => void handleSelectQualification(q.id, hasSchedule)}
                    className="flex w-full items-center gap-3 px-3.5 py-2.5 text-left text-sm transition-colors hover:bg-muted/60 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <span
                      className="size-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: q.color ?? "#98a0b3" }}
                    />
                    <span className="flex-1 truncate">{q.name}</span>
                    {hasSchedule && <Calendar className="size-4 text-muted-foreground" />}
                  </button>

                  {isExpanded && (
                    <div className="flex flex-col gap-2.5 border-t border-border bg-muted/40 p-3">
                      <Field>
                        <FieldLabel htmlFor={`sched-date-${q.id}`}>
                          Data e hora do retorno
                        </FieldLabel>
                        <Input
                          id={`sched-date-${q.id}`}
                          type="datetime-local"
                          value={scheduleAt}
                          onChange={(e) => setScheduleAt(e.target.value)}
                          className="min-h-10"
                        />
                      </Field>
                      <Field>
                        <FieldLabel htmlFor={`sched-phone-${q.id}`}>
                          Telefone do retorno (opcional)
                        </FieldLabel>
                        <Input
                          id={`sched-phone-${q.id}`}
                          value={schedulePhone}
                          onChange={(e) => setSchedulePhone(e.target.value)}
                          placeholder="Com DDD"
                          className="min-h-10"
                        />
                      </Field>
                      <Button
                        type="button"
                        size="sm"
                        className="min-h-10 w-full"
                        disabled={isSubmitting || !callId}
                        onClick={() => void handleScheduleQualify(q.id)}
                      >
                        Agendar e qualificar
                      </Button>
                    </div>
                  )}
                </div>
              )
            })
          )}
        </div>
      </section>
    </div>
  )
}
