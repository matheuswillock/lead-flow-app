/**
 * Diagnóstico de plano de saúde: escolhe até três planos do catálogo para um perfil.
 * Puro: sem I/O, sem React. Porta da seleção do MVP de diagnóstico, sobre as tabelas do simulador.
 */
import { isEligibleByLives, livesByBandFromAges, priceFor, type CatalogTable } from "./planSimulator"

export type DiagnosisMode = "reduction" | "new_plan"
export type CurrentAccommodation = "ward" | "room" | "unknown"
export type DesiredAccommodation = "ward" | "room" | "any"

export type DiagnosisInput = {
  mode: DiagnosisMode
  uf: string
  ages: number[]
  /** Redução: operadora atual (nome livre; "Outra" ou vazio = desconhecida). */
  currentOperator?: string | null
  currentAccommodation?: CurrentAccommodation | null
  currentHasCopay?: boolean | null
  /** Redução: mensalidade total atual, em reais. */
  currentMonthly?: number | null
  desiredAccommodation?: DesiredAccommodation | null
  /** Credenciado hospitalar de referência (id do catálogo). */
  hospitalId?: number | null
}

export type DiagnosisPick<T extends CatalogTable = CatalogTable> = { table: T; total: number; hasRef: boolean }

export type DiagnosisMarket = { median: number; count: number; current: number; noSave: boolean }

export type DiagnosisResult<T extends CatalogTable = CatalogTable> = {
  picks: DiagnosisPick<T>[]
  market: DiagnosisMarket | null
}

/** Valores reais de `acomodacao` no catálogo. "Ambulatorial" fica de fora do diagnóstico. */
export const ACCOMMODATION = { ward: "Enfermaria", room: "Apartamento" } as const

/** Nível de coparticipação, na ordem do MVP (0 = sem, 2 = total). */
const COPAY_LEVEL: Record<string, number> = {
  "Sem coparticipação": 0,
  "Coparticipação parcial": 1,
  "Coparticipação total": 2,
}

export const PREFERRED_FAMILIES = ["Porto Seguro", "SulAmérica", "Amil", "Bradesco"] as const
export const FALLBACK_FAMILIES = ["Alice", "NotreDame"] as const
const EXCLUDED_ON_REDUCTION = "Hapvida"

const MAX_PICKS = 3
const NETWORK_CAP = 300

/** Agrupa marcas da mesma operadora: Portomed é Porto Seguro; qualquer Hapvida* é Hapvida. */
export function operatorFamily(name: string): string {
  if (name === "Portomed") return "Porto Seguro"
  if (name.startsWith("Hapvida")) return "Hapvida"
  return name
}

function median(values: number[]): number {
  if (!values.length) return 0
  const sorted = [...values].sort((a, b) => a - b)
  const mid = sorted.length >> 1
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}

type Candidate<T extends CatalogTable> = DiagnosisPick<T> & { networkSize: number; savings: number; score: number }

export function pickDiagnosisPlans<T extends CatalogTable>(
  tables: readonly T[],
  input: DiagnosisInput,
  hospitalsByPlano: ReadonlyMap<number, ReadonlySet<number>>,
): DiagnosisResult<T> {
  const lives = livesByBandFromAges(input.ages)
  const totalLives = lives.reduce((sum, n) => sum + n, 0)
  if (totalLives === 0) return { picks: [], market: null }

  const hospitalId = input.hospitalId ?? null
  const base: Candidate<T>[] = []
  for (const table of tables) {
    if (table.estado !== input.uf) continue
    if (table.acomodacao !== ACCOMMODATION.ward && table.acomodacao !== ACCOMMODATION.room) continue
    if (!isEligibleByLives(table, totalLives)) continue
    const total = priceFor(table, lives)
    if (total == null) continue
    const network = hospitalsByPlano.get(table.planoId)
    base.push({
      table,
      total,
      hasRef: hospitalId != null && !!network?.has(hospitalId),
      networkSize: network?.size ?? 0,
      savings: 0,
      score: 0,
    })
  }

  return input.mode === "reduction"
    ? pickForReduction(base, input)
    : pickForNewPlan(base, input, totalLives)
}

function networkBonus(candidate: { networkSize: number }): number {
  return (Math.min(candidate.networkSize, NETWORK_CAP) / NETWORK_CAP) * 0.05
}

function pickForReduction<T extends CatalogTable>(
  base: Candidate<T>[],
  input: DiagnosisInput,
): DiagnosisResult<T> {
  const current = input.currentMonthly ?? 0
  if (current <= 0) return { picks: [], market: null }

  const hasRef = input.hospitalId != null
  const accommodations: string[] =
    input.currentAccommodation === "room" ? [ACCOMMODATION.room] : [ACCOMMODATION.ward, ACCOMMODATION.room]
  const currentFamily = input.currentOperator && input.currentOperator !== "Outra" ? operatorFamily(input.currentOperator) : ""

  const score = (c: Candidate<T>) => {
    const s = 1 - c.total / current
    // Alvo: economia entre 25% e 30%; fora disso a penalidade cresce mais rápido abaixo do alvo.
    let sc = s >= 0.25 && s <= 0.3 ? 0 : s > 0.3 ? (s - 0.3) * 1.4 : (0.25 - s) * 3
    if (hasRef && !c.hasRef) sc += 0.35
    if (input.currentHasCopay === false) sc += (COPAY_LEVEL[c.table.coparticipacao] ?? 0) * 0.045
    if (operatorFamily(c.table.operatorName) === currentFamily) sc += 0.2
    if (PREFERRED_FAMILIES.indexOf(operatorFamily(c.table.operatorName) as (typeof PREFERRED_FAMILIES)[number]) > 1) sc += 0.02
    sc -= networkBonus(c)
    return sc
  }

  const pool = base.filter(
    (c) => accommodations.includes(c.table.acomodacao) && operatorFamily(c.table.operatorName) !== EXCLUDED_ON_REDUCTION,
  )

  const bestBy = (families: readonly string[], minSavings: number) => {
    const byFamily = new Map<string, Candidate<T>>()
    for (const c of pool) {
      const family = operatorFamily(c.table.operatorName)
      if (!families.includes(family)) continue
      const savings = 1 - c.total / current
      if (savings < minSavings) continue
      const scored = { ...c, savings, score: score(c) }
      const best = byFamily.get(family)
      if (!best || scored.score < best.score) byFamily.set(family, scored)
    }
    return [...byFamily.values()].sort((a, b) => a.score - b.score)
  }

  let picks = bestBy(PREFERRED_FAMILIES, 0.1)
  const fill = (list: Candidate<T>[]) => {
    for (const c of list) {
      if (picks.length >= MAX_PICKS) break
      const family = operatorFamily(c.table.operatorName)
      if (!picks.some((p) => operatorFamily(p.table.operatorName) === family)) picks.push(c)
    }
  }
  if (picks.length < MAX_PICKS) fill(bestBy(PREFERRED_FAMILIES, 0.001))
  if (picks.length < MAX_PICKS) fill(bestBy(FALLBACK_FAMILIES, 0.1))
  if (picks.length < MAX_PICKS) fill(bestBy(FALLBACK_FAMILIES, 0.001))
  picks = picks.slice(0, MAX_PICKS).sort((a, b) => a.score - b.score)

  // Mediana do mercado: mesma acomodação do plano atual (ou todas, se não sabe), sem Hapvida.
  const sameProfile = base
    .filter((c) => {
      if (operatorFamily(c.table.operatorName) === EXCLUDED_ON_REDUCTION) return false
      if (input.currentAccommodation === "room") return c.table.acomodacao === ACCOMMODATION.room
      if (input.currentAccommodation === "ward") return c.table.acomodacao === ACCOMMODATION.ward
      return true
    })
    .map((c) => c.total)
  const market: DiagnosisMarket = { median: median(sameProfile), count: sameProfile.length, current, noSave: false }

  if (!picks.length) {
    // Nada mais barato: mostra as recomendadas mais em conta, sem economia.
    const byFamily = new Map<string, Candidate<T>>()
    const allowed: readonly string[] = [...PREFERRED_FAMILIES, ...FALLBACK_FAMILIES]
    for (const c of pool) {
      const family = operatorFamily(c.table.operatorName)
      if (!allowed.includes(family)) continue
      const best = byFamily.get(family)
      if (!best || c.total < best.total) byFamily.set(family, { ...c, savings: 1 - c.total / current })
    }
    picks = [...byFamily.values()].sort((a, b) => a.total - b.total).slice(0, MAX_PICKS)
    market.noSave = true
  }

  return { picks: picks.map(toPick), market }
}

function pickForNewPlan<T extends CatalogTable>(
  base: Candidate<T>[],
  input: DiagnosisInput,
  totalLives: number,
): DiagnosisResult<T> {
  const hasRef = input.hospitalId != null
  const accommodations: string[] =
    input.desiredAccommodation === "room"
      ? [ACCOMMODATION.room]
      : input.desiredAccommodation === "ward"
        ? [ACCOMMODATION.ward]
        : [ACCOMMODATION.ward, ACCOMMODATION.room]

  // Alvo: média perto de R$ 200 por pessoa; total acima de R$ 1.500 pesa forte.
  const score = (c: Candidate<T>) => {
    let sc = Math.abs(c.total / totalLives - 200) / 200
    if (c.total > 1500) sc += ((c.total - 1500) / 1500) * 2
    if (hasRef && !c.hasRef) sc += 0.35
    sc -= networkBonus(c)
    return sc
  }

  const byFamily = new Map<string, Candidate<T>>()
  for (const c of base) {
    if (!accommodations.includes(c.table.acomodacao)) continue
    const scored = { ...c, score: score(c) }
    const family = operatorFamily(c.table.operatorName)
    const best = byFamily.get(family)
    if (!best || scored.score < best.score) byFamily.set(family, scored)
  }
  const picks = [...byFamily.values()]
    .sort((a, b) => a.score - b.score)
    .slice(0, MAX_PICKS)
    .sort((a, b) => a.total - b.total)
  return { picks: picks.map(toPick), market: null }
}

function toPick<T extends CatalogTable>(c: Candidate<T>): DiagnosisPick<T> {
  return { table: c.table, total: c.total, hasRef: c.hasRef }
}
