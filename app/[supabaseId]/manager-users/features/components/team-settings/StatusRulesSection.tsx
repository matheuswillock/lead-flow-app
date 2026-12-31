"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { Plus } from "lucide-react"
import { Button } from "@/components/reui/button"
import { Checkbox } from "@/components/reui/checkbox"
import { Input } from "@/components/reui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/reui/select"
import { useTeamActions, useTeamResource } from "../../context/useTeamSettings"
import type { DirectorySession } from "../../services/ITeamDirectoryService"
import type { ITeamSettingsService } from "../../services/ITeamSettingsService"
import {
  findInvalidLeadTimes,
  haveRulesChanged,
  newCombinedRule,
  STATUS_OPTIONS,
  toRulesDraft,
  toRulesPayload,
  type LeadTimeDraft,
  type LeadTimeUnit,
  type StatusRulesDraft,
} from "../../utils/teamStatusRules"
import { CombinedRuleFields } from "./CombinedRuleFields"
import { ResourceState, SettingsSection } from "./SettingsSection"

const loadRules = (service: ITeamSettingsService, session: DirectorySession) => service.getStatusRules(session)

export function StatusRulesSection({ teamId, isReadOnly }: { teamId: string; isReadOnly: boolean }) {
  const rules = useTeamResource(teamId, loadRules)
  if (!rules.data) return <ResourceState resource={rules} label="Carregando regras do time" />
  return <StatusRulesForm teamId={teamId} saved={rules.data} isReadOnly={isReadOnly} onSaved={rules.reload} />
}

type StatusRulesFormProps = {
  teamId: string
  saved: Parameters<typeof toRulesDraft>[0]
  isReadOnly: boolean
  onSaved: () => Promise<void>
}

function StatusRulesForm({ teamId, saved, isReadOnly, onSaved }: StatusRulesFormProps) {
  const { isBusy, run } = useTeamActions(teamId)
  const initial = useMemo(() => toRulesDraft(saved), [saved])
  const [draft, setDraft] = useState<StatusRulesDraft>(initial)
  const newRuleCount = useRef(0)
  useEffect(() => setDraft(initial), [initial])
  const invalidStatuses = findInvalidLeadTimes(draft)

  const toggleDisabled = (status: string) =>
    setDraft(({ disabledStatuses, ...rest }) => ({
      ...rest,
      disabledStatuses: disabledStatuses.includes(status)
        ? disabledStatuses.filter((item) => item !== status)
        : [...disabledStatuses, status],
    }))
  const setLeadTime = (status: string, leadTime: LeadTimeDraft | null) =>
    setDraft((current) => {
      const { [status]: _removed, ...others } = current.leadTimes
      return { ...current, leadTimes: leadTime ? { ...others, [status]: leadTime } : others }
    })
  const setCombinedRules = (update: (rules: StatusRulesDraft["combinedRules"]) => StatusRulesDraft["combinedRules"]) =>
    setDraft((current) => ({ ...current, combinedRules: update(current.combinedRules) }))
  const addCombinedRule = () => {
    newRuleCount.current += 1
    const id = `nova-${newRuleCount.current}`
    setCombinedRules((rules) => [...rules, newCombinedRule(id)])
  }
  const save = async () => {
    const response = await run(
      (service, session) => service.saveStatusRules(session, toRulesPayload(draft)),
      "Regras do time salvas com sucesso."
    )
    if (response?.ok) await onSaved()
  }

  return (
    <div className="flex flex-col gap-8">
      <SettingsSection title="Status desabilitados" description="Impede que leads sejam movidos para os status marcados.">
        <div className="grid gap-x-6 sm:grid-cols-2">
          {STATUS_OPTIONS.map(({ value, label }) => (
            <label key={value} className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
              <Checkbox checked={draft.disabledStatuses.includes(value)} onCheckedChange={() => toggleDisabled(value)} />
              {label}
            </label>
          ))}
        </div>
      </SettingsSection>
      <SettingsSection title="Lead time por status" description="Tempo máximo que o card pode ficar parado em cada status.">
        <ul className="divide-y">
          {STATUS_OPTIONS.map(({ value, label }) => (
            <LeadTimeRow
              key={value}
              label={label}
              leadTime={draft.leadTimes[value]}
              isInvalid={invalidStatuses.includes(value)}
              onChange={(leadTime) => setLeadTime(value, leadTime)}
            />
          ))}
        </ul>
      </SettingsSection>
      <SettingsSection
        title="Regras combinadas"
        description="Exemplo: só mover para Boleto após DPS | Contrato."
        action={
          <Button type="button" variant="outline" onClick={addCombinedRule}>
            <Plus data-icon="inline-start" />
            Adicionar regra
          </Button>
        }
      >
        {draft.combinedRules.length > 0 ? (
          <ul className="divide-y border-t">
            {draft.combinedRules.map((rule, index) => (
              <CombinedRuleFields
                key={rule.id}
                position={index + 1}
                rule={rule}
                onChange={(next) => setCombinedRules((rules) => rules.map((item) => (item.id === rule.id ? next : item)))}
                onRemove={() => setCombinedRules((rules) => rules.filter((item) => item.id !== rule.id))}
              />
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">Nenhuma regra combinada cadastrada.</p>
        )}
      </SettingsSection>
      <Button
        type="button"
        className="self-end max-sm:w-full"
        disabled={isReadOnly || isBusy || invalidStatuses.length > 0 || !haveRulesChanged(initial, draft)}
        onClick={() => void save()}
      >
        {isBusy ? "Salvando…" : "Salvar regras"}
      </Button>
    </div>
  )
}

type LeadTimeRowProps = {
  label: string
  leadTime: LeadTimeDraft | undefined
  isInvalid: boolean
  onChange: (leadTime: LeadTimeDraft | null) => void
}

function LeadTimeRow({ label, leadTime, isInvalid, onChange }: LeadTimeRowProps) {
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 py-1.5">
      <label className="flex min-h-11 flex-1 basis-44 cursor-pointer items-center gap-3 text-sm">
        <Checkbox
          checked={leadTime !== undefined}
          onCheckedChange={(checked) => onChange(checked === true ? { value: "", unit: "hours" } : null)}
        />
        {label}
      </label>
      {leadTime && (
        <div className="flex gap-2 max-sm:w-full max-sm:pl-7">
          <Input
            type="number"
            min={1}
            step={1}
            inputMode="numeric"
            aria-label={`Prazo de ${label}`}
            aria-invalid={isInvalid}
            placeholder="Valor"
            className="w-24"
            value={leadTime.value}
            onChange={(event) => onChange({ ...leadTime, value: event.target.value })}
          />
          <Select value={leadTime.unit} onValueChange={(unit) => onChange({ ...leadTime, unit: unit as LeadTimeUnit })}>
            <SelectTrigger aria-label={`Unidade do prazo de ${label}`} className="w-28">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="hours">Horas</SelectItem>
              <SelectItem value="days">Dias</SelectItem>
            </SelectContent>
          </Select>
        </div>
      )}
      {isInvalid && (
        <p role="alert" className="basis-full pb-1 pl-7 text-sm text-destructive">
          Informe um número inteiro maior que zero.
        </p>
      )}
    </li>
  )
}
