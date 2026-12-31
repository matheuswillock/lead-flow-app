import { BadgeCheck, CalendarDays, KeyRound, ShieldCheck, Users } from "lucide-react"
import { DATE_BETWEEN_OPERATOR, MULTI_ANY_OF_OPERATOR } from "@/app/[supabaseId]/components/header-filters/filterPtBrLocale"
import { dateRangeValueText, renderDateRangeValue } from "@/app/[supabaseId]/components/header-filters/filterOptionRenderers"
import type { FilterField, FilterOption, FilterValueDisplayContext } from "@/components/reui/filters/filters-types"
import { TEAM_LEVELS, TEAM_PERMISSIONS } from "@/lib/teams/team-access"
import type { DirectoryTeam } from "@/lib/teams/team-directory"
import { LEVEL_LABELS, MASTER_LABEL, PERMISSION_LABELS } from "../utils/accessLabels"
import { SITUATION_LABELS } from "../utils/directoryUsers"
import { ToneBadge, ToneDot, type BadgeTone } from "./StatusBadges"

type ToneOption = FilterOption<{ tone: BadgeTone }>

function toToneOption(value: string, { label, tone }: { label: string; tone: BadgeTone }): ToneOption {
  return { value, label, icon: <ToneDot tone={tone} />, data: { tone } }
}

const LEVEL_OPTIONS: ToneOption[] = [
  toToneOption("master", MASTER_LABEL),
  ...TEAM_LEVELS.map((level) => toToneOption(level, LEVEL_LABELS[level])),
]
const SITUATION_OPTIONS = Object.entries(SITUATION_LABELS).map(([value, situation]) => toToneOption(value, situation))

/** O nível escolhido aparece no filtro com a mesma etiqueta da lista. */
function renderLevels({ options, values, labels }: FilterValueDisplayContext<unknown, { tone: BadgeTone }>) {
  if (values.length === 0) return labels.selectPlaceholder
  if (options.length > 2) return labels.valueCount(options.length)
  return (
    <span className="flex items-center gap-1">
      {options.map((option) => (
        <ToneBadge key={option.value} tone={option.data?.tone ?? "neutral"} hasDot className="px-2 py-0">
          {option.label}
        </ToneBadge>
      ))}
    </span>
  )
}

type FieldInput = Pick<FilterField, "id" | "label" | "icon" | "options"> & Partial<FilterField>

function multiselect(field: FieldInput, activeKeys: Set<string>): FilterField {
  return {
    type: "multiselect",
    operators: MULTI_ANY_OF_OPERATOR,
    defaultOperator: "is_any_of",
    disabled: activeKeys.has(field.id),
    data: { allowDuplicate: false },
    ...field,
  }
}

function levelField(id: string, label: string, activeKeys: Set<string>): FilterField {
  return multiselect(
    {
      id,
      label,
      icon: <ShieldCheck className="size-3.5" />,
      options: LEVEL_OPTIONS,
      renderValue: renderLevels as FilterField["renderValue"],
    },
    activeKeys
  )
}

export function buildUserFilterFields(teams: DirectoryTeam[], activeKeys: Set<string>): FilterField[] {
  return [
    multiselect(
      {
        id: "teams",
        label: "Times",
        icon: <Users className="size-3.5" />,
        options: teams.map((team) => ({ value: team.id, label: team.name })),
      },
      activeKeys
    ),
    levelField("levels", "Acesso", activeKeys),
    multiselect(
      {
        id: "permissions",
        label: "Permissões",
        icon: <KeyRound className="size-3.5" />,
        options: TEAM_PERMISSIONS.map((permission) => ({ value: permission, label: PERMISSION_LABELS[permission].label })),
      },
      activeKeys
    ),
    multiselect(
      { id: "situations", label: "Situação", icon: <BadgeCheck className="size-3.5" />, options: SITUATION_OPTIONS },
      activeKeys
    ),
  ]
}

export function buildTeamFilterFields(activeKeys: Set<string>): FilterField[] {
  return [
    levelField("levels", "Meu nível", activeKeys),
    {
      id: "joined",
      label: "Entrada no time",
      editor: "date-range",
      icon: <CalendarDays className="size-3.5" />,
      operators: DATE_BETWEEN_OPERATOR,
      defaultOperator: "between",
      renderValue: renderDateRangeValue as FilterField["renderValue"],
      valueText: dateRangeValueText as FilterField["valueText"],
      disabled: activeKeys.has("joined"),
      data: { allowDuplicate: false },
    },
  ]
}
