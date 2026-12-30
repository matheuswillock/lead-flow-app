/** Cores e ícones que identificam um time. O banco guarda só a chave; o visual é resolvido na tela. */
export const TEAM_COLORS = [
  { key: "red", label: "Vermelho", hex: "#ef4444" },
  { key: "orange", label: "Laranja", hex: "#f97316" },
  { key: "yellow", label: "Amarelo", hex: "#facc15" },
  { key: "green", label: "Verde", hex: "#22c55e" },
  { key: "blue", label: "Azul", hex: "#3b82f6" },
  { key: "indigo", label: "Anil", hex: "#4f46e5" },
  { key: "violet", label: "Violeta", hex: "#a855f7" },
] as const

export type TeamColorKey = (typeof TEAM_COLORS)[number]["key"]

export const TEAM_ICONS = [
  { key: "briefcase", label: "Maleta" },
  { key: "building", label: "Prédio" },
  { key: "target", label: "Alvo" },
  { key: "trophy", label: "Troféu" },
  { key: "award", label: "Medalha" },
  { key: "users", label: "Pessoas" },
  { key: "wallet", label: "Carteira" },
  { key: "calendar", label: "Calendário" },
] as const

export type TeamIconKey = (typeof TEAM_ICONS)[number]["key"]

export const TEAM_COLOR_KEYS = TEAM_COLORS.map((color) => color.key) as [TeamColorKey, ...TeamColorKey[]]
export const TEAM_ICON_KEYS = TEAM_ICONS.map((icon) => icon.key) as [TeamIconKey, ...TeamIconKey[]]

export const DEFAULT_TEAM_COLOR: TeamColorKey = "orange"
export const DEFAULT_TEAM_ICON: TeamIconKey = "briefcase"

/** Times antigos não têm cor nem ícone, e uma chave desconhecida não pode quebrar a tela. */
export function resolveTeamColor(value: unknown): TeamColorKey {
  return TEAM_COLOR_KEYS.find((key) => key === value) ?? DEFAULT_TEAM_COLOR
}

export function resolveTeamIcon(value: unknown): TeamIconKey {
  return TEAM_ICON_KEYS.find((key) => key === value) ?? DEFAULT_TEAM_ICON
}

export function teamColorHex(key: TeamColorKey): string {
  return TEAM_COLORS.find((color) => color.key === key)?.hex ?? TEAM_COLORS[1].hex
}
