"use client"

import { useEffect, useId, useState } from "react"
import { UserPlus } from "lucide-react"
import { Button } from "@/components/reui/button"
import { Field, FieldGroup, FieldLabel } from "@/components/reui/field"
import { Input } from "@/components/reui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/reui/select"
import { Skeleton } from "@/components/reui/skeleton"
import { TEAM_FUNCTIONS, TEAM_LEVELS, type TeamFunction, type TeamLevel } from "@/lib/teams/team-access"
import { useTeamActions } from "../../context/useTeamSettings"
import type { ExternalPerson } from "../../services/ITeamSettingsService"
import { FUNCTION_LABELS, LEVEL_LABELS } from "../../utils/accessLabels"
import { SwitchRow } from "../SwitchRow"
import { SettingsSection } from "./SettingsSection"

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const LOOKUP_DELAY_MS = 400

type Lookup = { state: "idle" } | { state: "loading" } | { state: "failed"; message: string } | { state: "done"; person: ExternalPerson }

/** Procura a pessoa enquanto o gestor digita, só com o e-mail completo. */
function useExternalPerson(teamId: string, email: string): Lookup {
  const { request } = useTeamActions(teamId)
  const [lookup, setLookup] = useState<Lookup>({ state: "idle" })
  useEffect(() => {
    if (!EMAIL.test(email)) {
      setLookup({ state: "idle" })
      return
    }
    let isCurrent = true
    setLookup({ state: "loading" })
    const timer = window.setTimeout(async () => {
      const response = await request((service, session) => service.findExternalPerson(session, email))
      if (!isCurrent) return
      setLookup(response.ok ? { state: "done", person: response.data } : { state: "failed", message: response.message })
    }, LOOKUP_DELAY_MS)
    return () => {
      isCurrent = false
      window.clearTimeout(timer)
    }
  }, [email, request])
  return lookup
}

function LookupResult({ lookup }: { lookup: Lookup }) {
  if (lookup.state === "idle") return null
  if (lookup.state === "loading") return <Skeleton className="h-5 w-56" aria-label="Procurando a pessoa" />
  if (lookup.state === "failed") return <p className="text-sm text-destructive">{lookup.message}</p>
  const { person } = lookup
  if (!person.found) return <p className="text-sm">Este e-mail não tem cadastro no Corretor Studio.</p>
  return (
    <p className="text-sm">
      <span className="font-medium">{person.name}</span>
      {!person.hasActiveAccount && ": a conta desta pessoa está inativa e não pode ser convidada."}
    </p>
  )
}

export function ExternalMemberInvite({ teamId, onInvited }: { teamId: string; onInvited: () => Promise<void> }) {
  const id = useId()
  const { isBusy, run } = useTeamActions(teamId)
  const [email, setEmail] = useState("")
  const [role, setRole] = useState<TeamLevel>("operator")
  const [functions, setFunctions] = useState<TeamFunction[]>(["SDR"])
  const normalizedEmail = email.trim().toLowerCase()
  const lookup = useExternalPerson(teamId, normalizedEmail)
  const canInvite = lookup.state === "done" && lookup.person.found && lookup.person.hasActiveAccount === true

  const invite = async () => {
    const response = await run((service, session) =>
      service.inviteExternal(session, { email: normalizedEmail, role, functions })
    )
    if (!response?.ok) return
    if (response.data?.requiresPayment && response.data.checkoutUrl) {
      window.location.href = response.data.checkoutUrl
      return
    }
    setEmail("")
    await onInvited()
  }

  return (
    <SettingsSection
      title="Convidar pessoa de outra conta"
      description="Para quem já usa o Corretor Studio em outra corretora. A vaga é cobrada nesta conta e o acesso sai depois do pagamento."
    >
      <FieldGroup className="gap-4">
        <Field className="gap-2">
          <FieldLabel htmlFor={`${id}-email`}>E-mail da pessoa</FieldLabel>
          <Input
            id={`${id}-email`}
            type="email"
            autoComplete="off"
            placeholder="nome@corretora.com.br"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
          <div aria-live="polite">
            <LookupResult lookup={lookup} />
          </div>
        </Field>
        {canInvite && (
          <>
            <Field className="gap-2">
              <FieldLabel htmlFor={`${id}-role`}>Nível de acesso</FieldLabel>
              <Select value={role} onValueChange={(value) => setRole(value as TeamLevel)}>
                <SelectTrigger id={`${id}-role`}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TEAM_LEVELS.map((level) => (
                    <SelectItem key={level} value={level} className="max-lg:min-h-11">
                      {LEVEL_LABELS[level].label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <div className="flex flex-col gap-1">
              {TEAM_FUNCTIONS.map((fn) => (
                <SwitchRow
                  key={fn}
                  {...FUNCTION_LABELS[fn]}
                  checked={functions.includes(fn)}
                  onToggle={() =>
                    setFunctions((current) => (current.includes(fn) ? current.filter((item) => item !== fn) : [...current, fn]))
                  }
                />
              ))}
            </div>
          </>
        )}
        <Button type="button" variant="outline" className="self-start" disabled={!canInvite || isBusy} onClick={() => void invite()}>
          <UserPlus data-icon="inline-start" />
          {isBusy ? "Convidando…" : "Convidar pessoa"}
        </Button>
      </FieldGroup>
    </SettingsSection>
  )
}
