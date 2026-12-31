"use client"

import { useId } from "react"
import { RadioGroup as RadioGroupPrimitive } from "radix-ui"
import { Field, FieldLabel } from "@/components/reui/field"
import { Input } from "@/components/reui/input"
import { cn } from "@/lib/utils"
import { TEAM_COLORS, TEAM_ICONS, type TeamColorKey, type TeamIconKey } from "@/lib/teams/team-appearance"
import type { TeamAppearanceInput } from "../services/ITeamDirectoryService"
import { TEAM_ICON_COMPONENTS, TEAM_TINT, teamColorStyle } from "./TeamMark"

const MIN_NAME_LENGTH = 2

export function isValidTeamName(name: string): boolean {
  return name.trim().length >= MIN_NAME_LENGTH
}

export function TeamNameField({ value, onChange }: { value: string; onChange: (name: string) => void }) {
  const id = useId()
  return (
    <Field className="gap-2">
      <FieldLabel htmlFor={id}>Nome do time</FieldLabel>
      <Input
        id={id}
        placeholder="Ex.: Comercial SP"
        autoComplete="off"
        maxLength={60}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </Field>
  )
}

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

type TeamAppearanceFieldsProps = { value: TeamAppearanceInput; onChange: (value: TeamAppearanceInput) => void }

export function TeamAppearanceFields({ value, onChange }: TeamAppearanceFieldsProps) {
  return (
    <>
      <TeamNameField value={value.name} onChange={(name) => onChange({ ...value, name })} />
      <ColorPicker value={value.color} onChange={(color) => onChange({ ...value, color })} />
      <IconPicker value={value.icon} color={value.color} onChange={(icon) => onChange({ ...value, icon })} />
    </>
  )
}
