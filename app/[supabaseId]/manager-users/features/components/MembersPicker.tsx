"use client"

import { useId, useState } from "react"
import { Checkbox } from "@/components/reui/checkbox"
import { Field, FieldDescription, FieldLabel } from "@/components/reui/field"
import { Input } from "@/components/reui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/reui/select"
import { TEAM_LEVELS, type TeamLevel } from "@/lib/teams/team-access"
import type { DirectoryUser } from "@/lib/teams/team-directory"
import { LEVEL_LABELS } from "../utils/accessLabels"
import { matchesSearch } from "../utils/directoryUsers"
import type { MemberLevels } from "../utils/teamMembers"

type MembersPickerProps = {
  people: DirectoryUser[]
  /** Quem está no time e não pode ser mudado por aqui, como o próprio gestor. */
  fixedCount: number
  members: MemberLevels
  onChange: (members: MemberLevels) => void
}

export function MembersPicker({ people, fixedCount, members, onChange }: MembersPickerProps) {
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
