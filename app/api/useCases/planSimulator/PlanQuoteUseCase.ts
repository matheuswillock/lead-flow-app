import type { PlanQuoteSource, Prisma } from "@prisma/client"
import { Output } from "@/lib/output"
import { buildShareSnapshot, newShareToken, quoteStateSchema, summarizeQuote, QUOTE_LIMITS, type QuoteState, type ShareDiagnosis } from "@/lib/planSimulator/quote"
import { PrismaPlanQuoteRepository, type PlanQuoteScope } from "@/app/api/infra/data/repositories/planCatalog/PrismaPlanQuoteRepository"
import { PrismaPlanCatalogReadRepository } from "@/app/api/infra/data/repositories/planCatalog/PrismaPlanCatalogReadRepository"
import { PlanSimulatorUseCase } from "./PlanSimulatorUseCase"

export const PLAN_QUOTE_MESSAGES = {
  INVALID_INPUT: "Dados da cotação inválidos.",
  NOT_FOUND: "Cotação não encontrada.",
  LEAD_NOT_FOUND: "Lead não encontrado neste time.",
  NAME_REQUIRED: "Dê um nome à cotação.",
  NO_PLANS: "Escolha ao menos um plano para enviar ao cliente.",
  NO_LIVES: "Informe ao menos uma vida para enviar a cotação ao cliente.",
  LINK_NOT_FOUND: "Este link não existe ou foi removido.",
  LINK_EXPIRED: "Este link expirou.",
  INTERNAL: "Erro ao processar a cotação.",
} as const

type LeadSummary = {
  id: string
  name: string
  phone: string | null
  email: string | null
  leadCode: string
}

type QuoteRow = {
  id: string
  nome: string
  leadId?: string | null
  lead?: LeadSummary | null
  state: Prisma.JsonValue
  resumo: Prisma.JsonValue | null
  /** Ausente em dublês de teste antigos: tratado como "simulator". */
  source?: PlanQuoteSource
  createdAt: Date
  updatedAt: Date
}

type QuoteRepo = Pick<PrismaPlanQuoteRepository, "list" | "findOwned" | "create" | "update" | "delete" | "createShare" | "findShareByToken"> &
  Partial<Pick<PrismaPlanQuoteRepository, "findTeamLead" | "listByLead" | "findLatestShareToken" | "recordQuoteActivity">>

export class PlanQuoteUseCase {
  constructor(
    private readonly quotes: QuoteRepo = new PrismaPlanQuoteRepository(),
    private readonly catalog = new PrismaPlanCatalogReadRepository(),
    private readonly simulator = new PlanSimulatorUseCase(),
  ) {}

  async list(scope: PlanQuoteScope): Promise<Output> {
    try {
      const rows = await this.quotes.list(scope)
      return new Output(true, [], [], rows.map(toListItem))
    } catch (error) {
      console.error("[PlanQuoteUseCase][list]", error)
      return new Output(false, [], [PLAN_QUOTE_MESSAGES.INTERNAL], null)
    }
  }

  async listByLead(teamId: string, leadId: string): Promise<Output> {
    try {
      if (this.quotes.findTeamLead) {
        const lead = await this.quotes.findTeamLead(leadId, teamId)
        if (!lead) return new Output(false, [], [PLAN_QUOTE_MESSAGES.LEAD_NOT_FOUND], null)
      }
      const rows = this.quotes.listByLead ? await this.quotes.listByLead(teamId, leadId) : []
      return new Output(true, [], [], rows.map(toLeadQuoteItem))
    } catch (error) {
      console.error("[PlanQuoteUseCase][listByLead]", error)
      return new Output(false, [], [PLAN_QUOTE_MESSAGES.INTERNAL], null)
    }
  }

  async get(id: string, scope: PlanQuoteScope): Promise<Output> {
    try {
      const row = await this.quotes.findOwned(id, scope)
      if (!row) return new Output(false, [], [PLAN_QUOTE_MESSAGES.NOT_FOUND], null)
      return new Output(true, [], [], toDetail(row))
    } catch (error) {
      console.error("[PlanQuoteUseCase][get]", error)
      return new Output(false, [], [PLAN_QUOTE_MESSAGES.INTERNAL], null)
    }
  }

  async create(
    scope: PlanQuoteScope,
    input: { nome: string; state: unknown; leadId?: string | null; source?: PlanQuoteSource },
  ): Promise<Output> {
    try {
      const nome = input.nome.trim().slice(0, QUOTE_LIMITS.maxNome)
      if (!nome) return new Output(false, [], [PLAN_QUOTE_MESSAGES.NAME_REQUIRED], null)
      const state = parseState(input.state)
      if (!state) return new Output(false, [], [PLAN_QUOTE_MESSAGES.INVALID_INPUT], null)
      if (input.leadId && this.quotes.findTeamLead) {
        const lead = await this.quotes.findTeamLead(input.leadId, scope.teamId)
        if (!lead) return new Output(false, [], [PLAN_QUOTE_MESSAGES.LEAD_NOT_FOUND], null)
      }

      const resumo = await this.resumoFor(state)
      const row = await this.quotes.create(scope, {
        nome,
        state: state as unknown as Prisma.InputJsonValue,
        resumo: resumo as unknown as Prisma.InputJsonValue,
        ...(input.leadId !== undefined ? { leadId: input.leadId } : {}),
        ...(input.source ? { source: input.source } : {}),
      })
      if (input.leadId) {
        await this.recordLeadQuoteActivity({
          leadId: input.leadId,
          createdBy: scope.ownerProfileId,
          row,
          action: "created",
          shareToken: null,
        })
      }
      return new Output(true, [], [], toDetail(row))
    } catch (error) {
      console.error("[PlanQuoteUseCase][create]", error)
      return new Output(false, [], [PLAN_QUOTE_MESSAGES.INTERNAL], null)
    }
  }

  async update(id: string, scope: PlanQuoteScope, input: { nome?: string; state?: unknown; leadId?: string | null }): Promise<Output> {
    try {
      const existing = await this.quotes.findOwned(id, scope)
      if (!existing) return new Output(false, [], [PLAN_QUOTE_MESSAGES.NOT_FOUND], null)

      const data: { nome?: string; state?: Prisma.InputJsonValue; resumo?: Prisma.InputJsonValue; leadId?: string | null } = {}
      if (input.nome !== undefined) {
        const nome = input.nome.trim().slice(0, QUOTE_LIMITS.maxNome)
        if (!nome) return new Output(false, [], [PLAN_QUOTE_MESSAGES.NAME_REQUIRED], null)
        data.nome = nome
      }
      if (input.state !== undefined) {
        const state = parseState(input.state)
        if (!state) return new Output(false, [], [PLAN_QUOTE_MESSAGES.INVALID_INPUT], null)
        data.state = state as unknown as Prisma.InputJsonValue
        data.resumo = (await this.resumoFor(state)) as unknown as Prisma.InputJsonValue
      }
      if (input.leadId !== undefined) {
        if (input.leadId && this.quotes.findTeamLead) {
          const lead = await this.quotes.findTeamLead(input.leadId, scope.teamId)
          if (!lead) return new Output(false, [], [PLAN_QUOTE_MESSAGES.LEAD_NOT_FOUND], null)
        }
        data.leadId = input.leadId
      }

      const row = await this.quotes.update(id, data)
      if (input.leadId && input.leadId !== existing.leadId) {
        const shareToken = this.quotes.findLatestShareToken ? await this.quotes.findLatestShareToken(id) : null
        await this.recordLeadQuoteActivity({
          leadId: input.leadId,
          createdBy: scope.ownerProfileId,
          row,
          action: shareToken ? "shared" : "linked",
          shareToken,
        })
      }
      return new Output(true, [], [], toDetail(row))
    } catch (error) {
      console.error("[PlanQuoteUseCase][update]", error)
      return new Output(false, [], [PLAN_QUOTE_MESSAGES.INTERNAL], null)
    }
  }

  async duplicate(id: string, scope: PlanQuoteScope): Promise<Output> {
    try {
      const existing = await this.quotes.findOwned(id, scope)
      if (!existing) return new Output(false, [], [PLAN_QUOTE_MESSAGES.NOT_FOUND], null)
      const copy = await this.quotes.create(scope, {
        nome: `${existing.nome} (cópia)`.slice(0, QUOTE_LIMITS.maxNome),
        state: existing.state as Prisma.InputJsonValue,
        resumo: (existing.resumo ?? undefined) as Prisma.InputJsonValue | undefined,
        ...(existing.leadId ? { leadId: existing.leadId } : {}),
      })
      return new Output(true, [], [], toDetail(copy))
    } catch (error) {
      console.error("[PlanQuoteUseCase][duplicate]", error)
      return new Output(false, [], [PLAN_QUOTE_MESSAGES.INTERNAL], null)
    }
  }

  async delete(id: string, scope: PlanQuoteScope): Promise<Output> {
    try {
      const existing = await this.quotes.findOwned(id, scope)
      if (!existing) return new Output(false, [], [PLAN_QUOTE_MESSAGES.NOT_FOUND], null)
      await this.quotes.delete(id)
      return new Output(true, [], [], { id })
    } catch (error) {
      console.error("[PlanQuoteUseCase][delete]", error)
      return new Output(false, [], [PLAN_QUOTE_MESSAGES.INTERNAL], null)
    }
  }

  /** Cria um link do cliente com snapshot imutável dos planos escolhidos. */
  async share(id: string, scope: PlanQuoteScope, now = new Date(), diagnosis?: ShareDiagnosis): Promise<Output> {
    try {
      const existing = await this.quotes.findOwned(id, scope)
      if (!existing) return new Output(false, [], [PLAN_QUOTE_MESSAGES.NOT_FOUND], null)
      const state = parseState(existing.state)
      if (!state) return new Output(false, [], [PLAN_QUOTE_MESSAGES.INVALID_INPUT], null)
      if (state.sel.length === 0) return new Output(false, [], [PLAN_QUOTE_MESSAGES.NO_PLANS], null)
      // Sem vidas os totais saem zerados: recusa antes de congelar um snapshot inválido.
      if (state.lives.every((n) => n === 0)) return new Output(false, [], [PLAN_QUOTE_MESSAGES.NO_LIVES], null)

      const plans = await this.simulator.snapshotPlans(state.sel, state.lives)
      if (plans.length === 0) return new Output(false, [], [PLAN_QUOTE_MESSAGES.NO_PLANS], null)

      const payload = buildShareSnapshot({
        nome: existing.nome,
        uf: state.uf,
        lives: state.lives,
        filters: state.filters,
        plans,
        now,
        diagnosis,
      })
      const token = newShareToken()
      await this.quotes.createShare(id, token, payload as unknown as Prisma.InputJsonValue)
      if (existing.leadId) {
        await this.recordLeadQuoteActivity({
          leadId: existing.leadId,
          createdBy: scope.ownerProfileId,
          row: existing,
          action: "shared",
          shareToken: token,
        })
      }
      return new Output(true, [], [], { token })
    } catch (error) {
      console.error("[PlanQuoteUseCase][share]", error)
      return new Output(false, [], [PLAN_QUOTE_MESSAGES.INTERNAL], null)
    }
  }

  /**
   * Cotação montada na aba Cotação do formulário de captação: cria já ligada ao lead,
   * com origem própria, e gera o link do cliente com o diagnóstico congelado.
   */
  async createFromPublicForm(
    scope: PlanQuoteScope,
    input: { nome: string; state: QuoteState; leadId: string | null; diagnosis: ShareDiagnosis },
    now = new Date(),
  ): Promise<Output> {
    const created = await this.create(scope, {
      nome: input.nome,
      state: input.state,
      leadId: input.leadId,
      source: "public_lead_form",
    })
    if (!created.isValid) return created
    const quoteId = (created.result as { id: string }).id
    const shared = await this.share(quoteId, scope, now, input.diagnosis)
    if (!shared.isValid) return shared
    return new Output(true, [], [], { quoteId, token: (shared.result as { token: string }).token })
  }

  /** Leitura pública pelo token. Sem autenticação: o token é o segredo. */
  async publicShare(token: string, now = new Date()): Promise<Output> {
    try {
      const share = await this.quotes.findShareByToken(token)
      if (!share) return new Output(false, [], [PLAN_QUOTE_MESSAGES.LINK_NOT_FOUND], null)
      if (share.expiresAt && share.expiresAt.getTime() < now.getTime()) {
        return new Output(false, [], [PLAN_QUOTE_MESSAGES.LINK_EXPIRED], null)
      }
      return new Output(true, [], [], share.payload)
    } catch (error) {
      console.error("[PlanQuoteUseCase][publicShare]", error)
      return new Output(false, [], [PLAN_QUOTE_MESSAGES.INTERNAL], null)
    }
  }

  private async resumoFor(state: QuoteState) {
    const tables = await this.catalog.tablesByChaves(state.sel)
    return summarizeQuote(tables, state.lives)
  }

  private async recordLeadQuoteActivity(params: {
    leadId: string
    createdBy: string
    row: QuoteRow
    action: "created" | "linked" | "shared"
    shareToken: string | null
  }) {
    if (!this.quotes.recordQuoteActivity) return
    const state = parseState(params.row.state)
    const resumo = parseResumo(params.row.resumo)
    const vidas = state ? state.lives.reduce((a, b) => a + b, 0) : 0
    const selecionados = state?.sel.length ?? 0
    const uf = state?.uf ?? null
    const verb = params.action === "shared" ? "Cotação enviada" : params.action === "created" ? "Cotação criada" : "Cotação vinculada"
    const parts = [
      `${verb}: ${params.row.nome}`,
      `${vidas} ${vidas === 1 ? "vida" : "vidas"}${uf ? ` · ${uf}` : ""}`,
      selecionados ? `${selecionados} ${selecionados === 1 ? "plano escolhido" : "planos escolhidos"}` : null,
      resumo?.min != null ? `a partir de ${formatBrl(resumo.min)}` : null,
    ].filter(Boolean)

    try {
      await this.quotes.recordQuoteActivity({
        leadId: params.leadId,
        createdBy: params.createdBy,
        body: parts.join(" · "),
        payload: {
          kind: "plan_quote",
          action: params.action,
          quoteId: params.row.id,
          quoteName: params.row.nome,
          uf,
          vidas,
          selecionados,
          minPrice: resumo?.min ?? null,
          nops: resumo?.nops ?? 0,
          shareToken: params.shareToken,
        } as Prisma.InputJsonValue,
      })
    } catch (error) {
      console.warn("[PlanQuoteUseCase][recordLeadQuoteActivity]", error)
    }
  }
}

function parseResumo(value: Prisma.JsonValue | null): { min: number | null; nops: number; vidas: number } | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null
  const obj = value as Record<string, unknown>
  return {
    min: typeof obj.min === "number" ? obj.min : null,
    nops: typeof obj.nops === "number" ? obj.nops : 0,
    vidas: typeof obj.vidas === "number" ? obj.vidas : 0,
  }
}

function formatBrl(value: number): string {
  return value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })
}

type LeadQuoteRow = QuoteRow & {
  owner?: { id: string; fullName: string | null } | null
  shares?: Array<{ token: string; createdAt: Date }>
}

function toLeadQuoteItem(row: LeadQuoteRow) {
  const state = parseState(row.state)
  const latestShare = row.shares?.[0] ?? null
  return {
    id: row.id,
    nome: row.nome,
    leadId: row.leadId ?? null,
    uf: state?.uf ?? null,
    vidas: state ? state.lives.reduce((a, b) => a + b, 0) : 0,
    selecionados: state?.sel.length ?? 0,
    resumo: row.resumo,
    shareToken: latestShare?.token ?? null,
    shareCreatedAt: latestShare ? latestShare.createdAt.toISOString() : null,
    source: row.source ?? "simulator",
    ownerName: row.owner?.fullName ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}

function parseState(value: unknown): QuoteState | null {
  const parsed = quoteStateSchema.safeParse(value)
  return parsed.success ? parsed.data : null
}

function toListItem(row: QuoteRow) {
  const state = parseState(row.state)
  return {
    id: row.id,
    nome: row.nome,
    leadId: row.leadId ?? null,
    lead: row.lead ?? null,
    uf: state?.uf ?? null,
    vidas: state ? state.lives.reduce((a, b) => a + b, 0) : 0,
    selecionados: state?.sel.length ?? 0,
    resumo: row.resumo,
    source: row.source ?? "simulator",
    updatedAt: row.updatedAt.toISOString(),
  }
}

function toDetail(row: QuoteRow) {
  return {
    id: row.id,
    nome: row.nome,
    leadId: row.leadId ?? null,
    lead: row.lead ?? null,
    state: parseState(row.state),
    resumo: row.resumo,
    source: row.source ?? "simulator",
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}
