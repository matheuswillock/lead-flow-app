const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR
const TIME_ZONE = "America/Sao_Paulo"

const TIME = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: TIME_ZONE })
const DATE = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: TIME_ZONE })
const DATE_TIME = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: TIME_ZONE,
})
const MONEY = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" })

export function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`
}

export function formatMoney(value: number): string {
  return MONEY.format(value)
}

export function formatDateTime(iso: string): string {
  return DATE_TIME.format(new Date(iso)).replace(", ", " às ")
}

/** "Há 8 min", "Ontem, 18:30", "Há 5 dias": o quanto faz importa mais que a data exata. */
export function formatElapsed(iso: string, now: Date): string {
  const date = new Date(iso)
  const elapsed = now.getTime() - date.getTime()
  if (elapsed < MINUTE) return "Agora"
  if (elapsed < HOUR) return `Há ${Math.floor(elapsed / MINUTE)} min`
  if (DATE.format(date) === DATE.format(now)) return `Há ${Math.floor(elapsed / HOUR)} h`
  if (DATE.format(date) === DATE.format(new Date(now.getTime() - DAY))) return `Ontem, ${TIME.format(date)}`
  const days = Math.max(2, Math.floor(elapsed / DAY))
  return days < 30 ? `Há ${days} dias` : DATE.format(date)
}

export function formatExpiration(iso: string, now: Date): string {
  const days = Math.ceil((new Date(iso).getTime() - now.getTime()) / DAY)
  return days <= 1 ? "vence em menos de 1 dia" : `vence em ${days} dias`
}

export function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean)
  const last = words.length > 1 ? words[words.length - 1] : ""
  return `${words[0]?.charAt(0) ?? ""}${last.charAt(0)}`.toUpperCase()
}

export function formatDay(iso: string): string {
  return DATE.format(new Date(iso))
}
