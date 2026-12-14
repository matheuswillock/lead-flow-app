import { randomBytes } from "node:crypto"
import { z } from "zod"
import { AGE_BANDS, priceFor, type CatalogTable, type LivesByBand, type SimulationFilters } from "./planSimulator"

export const QUOTE_LIMITS = { maxSelected: 40, maxNome: 80 } as const

const filtersSchema = z.object({
  acomodacoes: z.array(z.string().max(60)).max(10),
  coparticipacoes: z.array(z.string().max(60)).max(10),
  contratacoes: z.array(z.string().max(60)).max(10),
  hospitalIds: z.array(z.number().int().nonnegative()).max(30),
  mei: z.boolean(),
  respeitarMinimoVidas: z.boolean(),
  valorMin: z.number().nonnegative().nullable(),
  valorMax: z.number().nonnegative().nullable(),
})

/** Estado salvo da cotação (o que o corretor configurou). */
export const quoteStateSchema = z.object({
  lives: z.array(z.number().int().min(0).max(999)).length(AGE_BANDS.length),
  uf: z.string().length(2),
  filters: filtersSchema,
  sel: z.array(z.string().min(1).max(64)).max(QUOTE_LIMITS.maxSelected),
})

export type QuoteState = z.infer<typeof quoteStateSchema>

export type QuoteSummary = { min: number | null; nops: number; vidas: number }

/** Resumo mostrado na lista de cotações: menor valor entre os planos incluídos. */
export function summarizeQuote(tables: Pick<CatalogTable, "chave" | "precos">[], lives: LivesByBand): QuoteSummary {
  const totals = tables
    .map((t) => priceFor(t, lives))
    .filter((v): v is number => v != null)
  return {
    min: totals.length ? Math.min(...totals) : null,
    nops: totals.length,
    vidas: lives.reduce((a, b) => a + b, 0),
  }
}

/** Token público do link do cliente: 24 bytes aleatórios, base64url (32 caracteres). */
export function newShareToken(): string {
  return randomBytes(24).toString("base64url")
}

const networkEntrySchema = z.object({
  id: z.number().int(),
  nome: z.string(),
  bairro: z.string().nullable(),
  cidade: z.string().nullable(),
  uf: z.string().nullable(),
})

const snapshotPlanSchema = z.object({
  chave: z.string(),
  operadora: z.string(),
  logoPath: z.string(),
  produto: z.string(),
  precos: z.record(z.string(), z.number()),
  plano: z.string(),
  tabela: z.string(),
  acomodacao: z.string(),
  contratacao: z.string(),
  coparticipacao: z.string(),
  coparticipacaoTabela: z.string(),
  aceitaMei: z.boolean(),
  vidasMin: z.number(),
  vidasMax: z.number(),
  total: z.number(),
  regras: z.array(z.object({ tipo: z.string(), texto: z.string() })),
  rede: z.object({
    hospitais: z.array(networkEntrySchema.extend({ siglas: z.array(z.string()) })),
    laboratorios: z.array(networkEntrySchema),
  }),
})

/** Respostas e resultado do diagnóstico feito na aba Cotação do formulário de captação. */
export const shareDiagnosisSchema = z.object({
  mode: z.enum(["reduction", "new_plan"]),
  firstName: z.string().max(80),
  ages: z.array(z.number().int().min(0).max(120)).min(1).max(30),
  currentOperator: z.string().max(80).nullable(),
  currentAccommodation: z.enum(["ward", "room", "unknown"]).nullable(),
  currentHasCopay: z.boolean().nullable(),
  currentMonthly: z.number().nonnegative().nullable(),
  timeInPlan: z.enum(["lt6m", "6m_1y", "1y_2y", "gt2y"]).nullable(),
  desiredAccommodation: z.enum(["ward", "room", "any"]).nullable(),
  hospital: networkEntrySchema.omit({ uf: true }).nullable(),
  /** Planos na ordem do diagnóstico (a lista `plans` do snapshot vem por preço). */
  picks: z.array(z.object({ chave: z.string(), hasRef: z.boolean() })),
  market: z.object({ median: z.number(), count: z.number().int(), current: z.number(), noSave: z.boolean() }).nullable(),
  /** Consultor responsável, para o botão de WhatsApp do cliente. Sem e-mail. */
  advisor: z.object({ name: z.string(), whatsapp: z.string().nullable() }).nullable(),
})

export type ShareDiagnosis = z.infer<typeof shareDiagnosisSchema>

/** Formato do snapshot do link público. Valida na leitura: um snapshot fora do formato vira "link indisponível". */
export const shareSnapshotSchema = z.object({
  v: z.literal(1),
  nome: z.string(),
  geradoEm: z.string(),
  uf: z.string().length(2),
  lives: z.array(z.number().int().min(0)).length(AGE_BANDS.length),
  filters: filtersSchema,
  plans: z.array(snapshotPlanSchema),
  diagnosis: shareDiagnosisSchema.optional(),
})

/** Detalhe de um plano incluído, congelado no momento do envio. */
export type SnapshotPlan = {
  chave: string
  operadora: string
  logoPath: string
  produto: string
  precos: Record<string, number>
  plano: string
  tabela: string
  acomodacao: string
  contratacao: string
  coparticipacao: string
  coparticipacaoTabela: string
  aceitaMei: boolean
  vidasMin: number
  vidasMax: number
  total: number
  regras: { tipo: string; texto: string }[]
  rede: { hospitais: { id: number; nome: string; bairro: string | null; cidade: string | null; uf: string | null; siglas: string[] }[]; laboratorios: { id: number; nome: string; bairro: string | null; cidade: string | null; uf: string | null }[] }
}

export type ShareSnapshot = {
  v: 1
  nome: string
  geradoEm: string
  uf: string
  lives: LivesByBand
  filters: SimulationFilters
  plans: SnapshotPlan[]
  diagnosis?: ShareDiagnosis
}

/** Snapshot imutável: o link mostra exatamente o que foi enviado, mesmo que o catálogo mude depois. */
export function buildShareSnapshot(input: {
  nome: string
  uf: string
  lives: LivesByBand
  filters: SimulationFilters
  plans: SnapshotPlan[]
  now: Date
  diagnosis?: ShareDiagnosis
}): ShareSnapshot {
  return {
    v: 1,
    nome: input.nome.slice(0, QUOTE_LIMITS.maxNome),
    geradoEm: input.now.toISOString(),
    uf: input.uf,
    lives: input.lives,
    filters: input.filters,
    plans: [...input.plans].sort((a, b) => a.total - b.total),
    ...(input.diagnosis ? { diagnosis: input.diagnosis } : {}),
  }
}
