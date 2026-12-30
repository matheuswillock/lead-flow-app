"use client"

import { useId, useState } from "react"
import { ChevronDown, Plus, Trash2 } from "lucide-react"
import { Badge } from "@/components/reui/badge"
import { Button } from "@/components/reui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/reui/select"
import { Switch } from "@/components/reui/switch"
import { cn } from "@/lib/utils"
import { RadioGroup as RadioGroupPrimitive } from "radix-ui"
import {
  permissionsAllowedFor,
  TEAM_FUNCTIONS,
  TEAM_LEVELS,
  type TeamAccessInput,
  type TeamLevel,
} from "@/lib/teams/team-access"
import type { DirectoryTeam } from "@/lib/teams/team-directory"
import { FUNCTION_LABELS, LEVEL_LABELS, PERMISSION_LABELS } from "../utils/accessLabels"
import { emptyAccess, withLevel } from "../utils/directoryUsers"
import { LevelBadge } from "./StatusBadges"

type TeamOption = Pick<DirectoryTeam, "id" | "name">

function toggle<T>(items: T[], item: T): T[] {
  return items.includes(item) ? items.filter((other) => other !== item) : [...items, item]
}

type SwitchRowProps = {
  label: string
  description: string
  checked: boolean
  disabled?: boolean
  onToggle: () => void
}

function SwitchRow({ label, description, checked, disabled, onToggle }: SwitchRowProps) {
  const id = useId()
  return (
    <label htmlFor={id} className={cn("flex min-h-11 items-center justify-between gap-4 py-2", !disabled && "cursor-pointer")}>
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="text-sm font-medium">{label}</span>
        <span id={`${id}-description`} className="text-sm text-muted-foreground">
          {description}
        </span>
      </span>
      <Switch
        id={id}
        aria-label={label}
        aria-describedby={`${id}-description`}
        checked={checked}
        disabled={disabled}
        onCheckedChange={onToggle}
      />
    </label>
  )
}

function SectionLabel({ children, id }: { children: React.ReactNode; id?: string }) {
  return (
    <h4 id={id} className="text-sm font-medium">
      {children}
    </h4>
  )
}

function LevelPicker({ value, onChange }: { value: TeamLevel; onChange: (level: TeamLevel) => void }) {
  const labelId = useId()
  return (
    <div className="flex flex-col gap-2">
      <SectionLabel id={labelId}>Nível de acesso</SectionLabel>
      <RadioGroupPrimitive.Root
        aria-labelledby={labelId}
        value={value}
        onValueChange={(level) => onChange(level as TeamLevel)}
        className="grid grid-cols-3 gap-1 rounded-lg border bg-card p-1"
      >
        {TEAM_LEVELS.map((level) => (
          <RadioGroupPrimitive.Item
            key={level}
            value={level}
            className="min-h-9 rounded-md px-1 text-sm font-medium text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring data-[state=checked]:bg-muted data-[state=checked]:text-foreground max-lg:min-h-11"
          >
            {LEVEL_LABELS[level].label}
          </RadioGroupPrimitive.Item>
        ))}
      </RadioGroupPrimitive.Root>
      <p className="text-sm text-muted-foreground">{LEVEL_LABELS[value].description}</p>
    </div>
  )
}

function AccessDetails(props: {
  access: TeamAccessInput
  isMaster: boolean
  onChange: (access: TeamAccessInput) => void
}) {
  const { access, isMaster, onChange } = props
  const permissions = permissionsAllowedFor(access.role)
  return (
    <div className="flex flex-col gap-6 pt-4">
      <LevelPicker value={access.role} onChange={(role) => onChange(withLevel(access, role))} />
      <div className="flex flex-col gap-1">
        <SectionLabel>Funções</SectionLabel>
        {TEAM_FUNCTIONS.map((fn) => (
          <SwitchRow
            key={fn}
            {...FUNCTION_LABELS[fn]}
            checked={access.functions.includes(fn)}
            onToggle={() => onChange({ ...access, functions: toggle(access.functions, fn) })}
          />
        ))}
      </div>
      {permissions.length > 0 && (
        <div className="flex flex-col gap-1">
          <SectionLabel>Permissões delegadas</SectionLabel>
          {!isMaster && (
            <p className="text-sm text-muted-foreground">Só o master da conta pode alterar estas permissões.</p>
          )}
          {permissions.map((permission) => (
            <SwitchRow
              key={permission}
              {...PERMISSION_LABELS[permission]}
              checked={access.permissions.includes(permission)}
              disabled={!isMaster}
              onToggle={() => onChange({ ...access, permissions: toggle(access.permissions, permission) })}
            />
          ))}
        </div>
      )}
    </div>
  )
}

function TeamPicker({ value, options, onChange }: { value: string; options: TeamOption[]; onChange: (teamId: string) => void }) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger aria-label="Time" className="min-w-0 flex-1 max-md:text-base">
        <SelectValue placeholder="Selecione o time" />
      </SelectTrigger>
      <SelectContent>
        {options.map((team) => (
          <SelectItem key={team.id} value={team.id} className="max-lg:min-h-11">
            {team.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

type SingleTeamAccessProps = {
  value: TeamAccessInput
  teams: TeamOption[]
  isMaster: boolean
  error?: string
  onChange: (access: TeamAccessInput) => void
}

/** Um time só: criar pessoa e aprovar cadastro. */
export function SingleTeamAccess({ value, teams, isMaster, error, onChange }: SingleTeamAccessProps) {
  return (
    <section className="flex flex-col gap-3">
      <h3 className="text-sm font-semibold">Time e acesso</h3>
      <TeamPicker value={value.teamId} options={teams} onChange={(teamId) => onChange({ ...value, teamId })} />
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <AccessDetails access={value} isMaster={isMaster} onChange={onChange} />
    </section>
  )
}

type MultiTeamAccessProps = Omit<SingleTeamAccessProps, "value" | "onChange"> & {
  value: TeamAccessInput[]
  onChange: (memberships: TeamAccessInput[]) => void
}

/** Vários times, cada um com o próprio nível. Um aberto por vez para a lista não virar um paredão. */
export function MultiTeamAccess({ value, teams, isMaster, error, onChange }: MultiTeamAccessProps) {
  const [openTeamId, setOpenTeamId] = useState<string | null>(null)
  const replace = (index: number, access: TeamAccessInput) =>
    onChange(value.map((current, position) => (position === index ? access : current)))
  const optionsFor = (index: number) =>
    teams.filter((team) => !value.some((access, position) => position !== index && access.teamId === team.id))

  return (
    <section className="flex flex-col gap-3">
      <h3 className="text-sm font-semibold">Times e acessos</h3>
      {value.map((access, index) => {
        const team = teams.find(({ id }) => id === access.teamId)
        const isOpen = team !== undefined && openTeamId === team.id
        return (
          <div key={access.teamId || "novo"} className="rounded-lg border p-3">
            <div className="flex items-center gap-2">
              {team ? (
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpenTeamId(isOpen ? null : team.id)}
                  className="flex min-h-11 min-w-0 flex-1 flex-wrap items-center gap-2 rounded-md px-1 text-left text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <ChevronDown aria-hidden className={cn("size-4 shrink-0 text-muted-foreground transition-transform", isOpen && "rotate-180")} />
                  <span className="min-w-0 break-words">{team.name}</span>
                  {!isOpen && (
                    <>
                      <LevelBadge level={access.role} />
                      {access.functions.map((fn) => (
                        <Badge key={fn} variant="outline">
                          {FUNCTION_LABELS[fn].label}
                        </Badge>
                      ))}
                    </>
                  )}
                </button>
              ) : (
                <TeamPicker
                  value=""
                  options={optionsFor(index)}
                  onChange={(teamId) => {
                    replace(index, { ...access, teamId })
                    setOpenTeamId(teamId)
                  }}
                />
              )}
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={team ? `Remover do time ${team.name}` : "Cancelar a inclusão no time"}
                onClick={() => onChange(value.filter((_, position) => position !== index))}
              >
                <Trash2 />
              </Button>
            </div>
            {isOpen && <AccessDetails access={access} isMaster={isMaster} onChange={(next) => replace(index, next)} />}
          </div>
        )
      })}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {value.length < teams.length && value.every((access) => access.teamId) && (
        <Button type="button" variant="outline" className="self-start" onClick={() => onChange([...value, emptyAccess()])}>
          <Plus data-icon="inline-start" />
          Adicionar a um time
        </Button>
      )}
    </section>
  )
}
