"use client"

import { useId, useState } from "react"
import { RadioGroup as RadioGroupPrimitive } from "radix-ui"
import { Checkbox } from "@/components/reui/checkbox"
import { Field, FieldDescription, FieldLabel } from "@/components/reui/field"
import { Input } from "@/components/reui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/reui/select"
import { cn } from "@/lib/utils"
import { TEAM_LEVELS, type TeamLevel } from "@/lib/teams/team-access"
import {
  DEFAULT_TEAM_COLOR,
  DEFAULT_TEAM_ICON,
  TEAM_COLORS,
  TEAM_ICONS,
  type TeamColorKey,
  type TeamIconKey,
} from "@/lib/teams/team-appearance"
import type { DirectoryTeam, DirectoryUser, TeamDirectory } from "@/lib/teams/team-directory"
import { useTeamDirectory } from "../context/TeamDirectoryContext"
import { LEVEL_LABELS } from "../utils/accessLabels"
import { matchesSearch } from "../utils/directoryUsers"
import { DialogPrimaryButton, DialogSecondaryButton, DirectoryDialog } from "./DirectoryDialog"
import { TeamPriceNote } from "./DirectoryNote"
import { TEAM_ICON_COMPONENTS, TEAM_TINT, teamColorStyle } from "./TeamMark"

const MIN_NAME_LENGTH = 2
type MemberLevels = Record<string, TeamLevel>

function ColorPicker({ value, onChange }: { value: TeamColorKey; onChange: (color: TeamColorKey) => void }) {
  const labelId = useId()
  return (
    <div className="flex flex-col gap-2">
      <span id={labelId} className="text-sm font-medium">
        Cor
      </span>
      <RadioGroupPrimitive.Root
        aria-labelledby={labelId}
        value={value}
        onValueChange={(color) => onChange(color as TeamColorKey)}
        className="-mx-1 flex flex-wrap gap-1 max-lg:-mx-2 max-sm:max-w-52"
      >
        {TEAM_COLORS.map((color) => (
          <RadioGroupPrimitive.Item
            key={color.key}
            value={color.key}
            aria-label={color.label}
            title={color.label}
            style={teamColorStyle(color.key)}
            className="flex size-9 items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring max-lg:size-11"
          >
            <span
              className={cn(
                "size-7 rounded-full bg-(--team-color)",
                value === color.key && "ring-2 ring-foreground ring-offset-2 ring-offset-background"
              )}
            />
          </RadioGroupPrimitive.Item>
        ))}
      </RadioGroupPrimitive.Root>
    </div>
  )
}

type IconPickerProps = { value: TeamIconKey; color: TeamColorKey; onChange: (icon: TeamIconKey) => void }

function IconPicker({ value, color, onChange }: IconPickerProps) {
  const labelId = useId()
  return (
    <div className="flex flex-col gap-2">
      <span id={labelId} className="text-sm font-medium">
        Ícone
      </span>
      <RadioGroupPrimitive.Root
        aria-labelledby={labelId}
        value={value}
        onValueChange={(icon) => onChange(icon as TeamIconKey)}
        className="flex flex-wrap gap-2 max-sm:max-w-52"
        style={teamColorStyle(color)}
      >
        {TEAM_ICONS.map(({ key, label }) => {
          const Icon = TEAM_ICON_COMPONENTS[key]
          return (
            <RadioGroupPrimitive.Item
              key={key}
              value={key}
              aria-label={label}
              title={label}
              className={cn(
                "flex size-11 items-center justify-center rounded-lg border text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring",
                value === key && ["border-(--team-color)", TEAM_TINT]
              )}
            >
              <Icon className="size-5" aria-hidden />
            </RadioGroupPrimitive.Item>
          )
        })}
      </RadioGroupPrimitive.Root>
    </div>
  )
}

type MembersPickerProps = {
  people: DirectoryUser[]
  /** Quem está no time e não pode ser mudado por aqui, como o próprio gestor. */
  fixedCount: number
  members: MemberLevels
  onChange: (members: MemberLevels) => void
}

function MembersPicker({ people, fixedCount, members, onChange }: MembersPickerProps) {
  const id = useId()
  const [search, setSearch] = useState("")
  const found = people.filter((person) => matchesSearch({ ...person, email: "", phone: null }, search))
  const toggle = (profileId: string) => {
    const { [profileId]: current, ...others } = members
    onChange(current ? others : { ...members, [profileId]: "operator" })
  }
  return (
    <Field className="gap-2">
      <FieldLabel htmlFor={id}>Membros ({Object.keys(members).length + fixedCount})</FieldLabel>
      <FieldDescription>Funções e permissões são definidas ao editar cada usuário.</FieldDescription>
      <Input id={id} type="search" placeholder="Buscar por nome" value={search} onChange={(event) => setSearch(event.target.value)} />
      <ul className="divide-y">
        {found.map((person) => {
          const level = members[person.id]
          return (
            <li key={person.id} className="flex h-15 items-center gap-3">
              <label className="flex h-full min-w-0 flex-1 cursor-pointer items-center gap-3 text-sm">
                <Checkbox checked={Boolean(level)} onCheckedChange={() => toggle(person.id)} />
                <span className="truncate">{person.name}</span>
              </label>
              {level && (
                <Select value={level} onValueChange={(next) => onChange({ ...members, [person.id]: next as TeamLevel })}>
                  <SelectTrigger aria-label={`Nível de ${person.name}`} className="w-34 shrink-0">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TEAM_LEVELS.map((option) => (
                      <SelectItem key={option} value={option} className="max-lg:min-h-11">
                        {LEVEL_LABELS[option].label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </li>
          )
        })}
      </ul>
      {found.length === 0 && (
        <p className="py-3 text-sm text-muted-foreground">
          {people.length === 0 ? "Ninguém para adicionar ainda." : "Ninguém encontrado com esse nome."}
        </p>
      )}
    </Field>
  )
}

function initialMembers(people: DirectoryUser[], teamId: string | undefined): MemberLevels {
  return Object.fromEntries(
    people.flatMap((person) => {
      const membership = person.memberships.find((item) => item.teamId === teamId)
      return membership ? [[person.id, membership.role]] : []
    })
  )
}

type TeamFormDialogProps = {
  /** Ausente ao criar. */
  team?: DirectoryTeam
  directory: TeamDirectory
  onClose: () => void
}

export function TeamFormDialog({ team, directory, onClose }: TeamFormDialogProps) {
  const { createTeam, isSaving, updateTeam } = useTeamDirectory()
  const nameId = useId()
  const people = directory.users.filter((user) => !user.isLocked)
  const [name, setName] = useState(team?.name ?? "")
  const [color, setColor] = useState<TeamColorKey>(team?.color ?? DEFAULT_TEAM_COLOR)
  const [icon, setIcon] = useState<TeamIconKey>(team?.icon ?? DEFAULT_TEAM_ICON)
  const [members, setMembers] = useState(() => initialMembers(people, team?.id))
  const fixedCount = directory.users.filter(
    (user) => user.isLocked && user.memberships.some((membership) => membership.teamId === team?.id)
  ).length

  const save = async () => {
    const appearance = { name: name.trim(), color, icon }
    const wasSaved = team
      ? await updateTeam(team.id, {
          ...appearance,
          ...(team.canManageUsers
            ? { members: Object.entries(members).map(([profileId, role]) => ({ profileId, role })) }
            : {}),
        })
      : await createTeam(appearance)
    if (wasSaved) onClose()
  }

  const saveLabel = team ? "Salvar alterações" : "Criar time"
  return (
    <DirectoryDialog
      title={team ? "Editar time" : "Criar time"}
      onClose={onClose}
      isBusy={isSaving}
      footer={
        <>
          <DialogSecondaryButton onClick={onClose} disabled={isSaving}>
            Cancelar
          </DialogSecondaryButton>
          <DialogPrimaryButton onClick={save} disabled={isSaving || name.trim().length < MIN_NAME_LENGTH}>
            {isSaving ? "Salvando…" : saveLabel}
          </DialogPrimaryButton>
        </>
      }
    >
      <Field className="gap-2">
        <FieldLabel htmlFor={nameId}>Nome do time</FieldLabel>
        <Input
          id={nameId}
          placeholder="Ex.: Comercial SP"
          autoComplete="off"
          maxLength={60}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
      </Field>
      <ColorPicker value={color} onChange={setColor} />
      <IconPicker value={icon} color={color} onChange={setIcon} />
      {team?.canManageUsers && (
        <MembersPicker people={people} fixedCount={fixedCount} members={members} onChange={setMembers} />
      )}
      {!team && (
        <>
          <p className="text-sm text-muted-foreground">Você adiciona as pessoas depois que o time for criado.</p>
          <TeamPriceNote seats={directory.seats} isMaster={directory.viewer.isMaster} />
        </>
      )}
    </DirectoryDialog>
  )
}
