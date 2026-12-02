import { describe, expect, it } from "bun:test"
import { EMPTY_FILTERS } from "@/lib/planSimulator/planSimulator"
import { PlanQuoteUseCase, PLAN_QUOTE_MESSAGES } from "./PlanQuoteUseCase"

const scope = { teamId: "team-1", ownerProfileId: "profile-1" }

function stateWith(lives: number[], sel: string[]) {
  return { lives, uf: "SP", filters: EMPTY_FILTERS, sel }
}

function build(state: unknown) {
  const calls = { createShare: 0, snapshotPlans: 0 }
  const quotes = {
    list: async () => [],
    findOwned: async () => ({ id: "q1", nome: "Padaria", state, resumo: null, createdAt: new Date(), updatedAt: new Date() }),
    create: async () => { throw new Error("não usado") },
    update: async () => { throw new Error("não usado") },
    delete: async () => {},
    createShare: async () => { calls.createShare += 1; return { id: "s1", token: "t", createdAt: new Date() } },
    findShareByToken: async () => null,
  }
  const simulator = {
    snapshotPlans: async () => {
      calls.snapshotPlans += 1
      return [{ chave: "abc", total: 100 }]
    },
  }
  const useCase = new PlanQuoteUseCase(quotes as never, {} as never, simulator as never)
  return { useCase, calls }
}

describe("PlanQuoteUseCase.share", () => {
  it("recusa o link quando a cotação não tem vidas, sem gerar snapshot", async () => {
    const { useCase, calls } = build(stateWith([0, 0, 0, 0, 0, 0, 0, 0, 0, 0], ["abc"]))
    const out = await useCase.share("q1", scope)
    expect(out.isValid).toBe(false)
    expect(out.errorMessages).toContain(PLAN_QUOTE_MESSAGES.NO_LIVES)
    expect(calls.snapshotPlans).toBe(0)
    expect(calls.createShare).toBe(0)
  })

  it("recusa quando não há planos escolhidos", async () => {
    const { useCase, calls } = build(stateWith([2, 0, 0, 0, 0, 0, 0, 0, 0, 0], []))
    const out = await useCase.share("q1", scope)
    expect(out.errorMessages).toContain(PLAN_QUOTE_MESSAGES.NO_PLANS)
    expect(calls.createShare).toBe(0)
  })

  it("cria o link quando há vidas e planos", async () => {
    const { useCase, calls } = build(stateWith([2, 0, 0, 0, 0, 0, 0, 0, 0, 0], ["abc"]))
    const out = await useCase.share("q1", scope)
    expect(out.isValid).toBe(true)
    expect((out.result as { token: string }).token).toMatch(/^[A-Za-z0-9_-]{32}$/)
    expect(calls.createShare).toBe(1)
  })
})

describe("PlanQuoteUseCase leadId", () => {
  it("permite criar cotação sem leadId", async () => {
    let createdData: Record<string, unknown> | null = null
    const quotes = {
      list: async () => [],
      findOwned: async () => null,
      create: async (_scope: unknown, data: Record<string, unknown>) => {
        createdData = data
        return { id: "q1", nome: "Sem lead", leadId: null, lead: null, state: stateWith([1, 0, 0, 0, 0, 0, 0, 0, 0, 0], []), resumo: null, createdAt: new Date(), updatedAt: new Date() }
      },
      update: async () => { throw new Error("não usado") },
      delete: async () => {},
      createShare: async () => { throw new Error("não usado") },
      findShareByToken: async () => null,
      findTeamLead: async () => ({ id: "lead-1" }),
    }
    const catalog = { tablesByChaves: async () => [] }
    const useCase = new PlanQuoteUseCase(quotes as never, catalog as never, {} as never)

    const out = await useCase.create(scope, { nome: "Sem lead", state: stateWith([1, 0, 0, 0, 0, 0, 0, 0, 0, 0], []) })
    expect(out.isValid).toBe(true)
    expect((createdData as { leadId?: string | null } | null)?.leadId).toBeUndefined()
  })

  it("vincula e desvincula lead pertencente ao time no update", async () => {
    let updatedData: Record<string, unknown> | null = null
    const quotes = {
      list: async () => [],
      findOwned: async () => ({ id: "q1", nome: "Padaria", leadId: null, lead: null, state: stateWith([1, 0, 0, 0, 0, 0, 0, 0, 0, 0], []), resumo: null, createdAt: new Date(), updatedAt: new Date() }),
      create: async () => { throw new Error("não usado") },
      update: async (_id: string, data: Record<string, unknown>) => {
        updatedData = data
        return {
          id: "q1",
          nome: "Padaria",
          leadId: (data.leadId as string | null) ?? null,
          lead: data.leadId ? { id: "lead-1", name: "Maria", phone: "11999990000", email: null, leadCode: "L-1" } : null,
          state: stateWith([1, 0, 0, 0, 0, 0, 0, 0, 0, 0], []),
          resumo: null,
          createdAt: new Date(),
          updatedAt: new Date(),
        }
      },
      delete: async () => {},
      createShare: async () => { throw new Error("não usado") },
      findShareByToken: async () => null,
      findTeamLead: async (leadId: string) => (leadId === "lead-1" ? { id: "lead-1" } : null),
    }
    const useCase = new PlanQuoteUseCase(quotes as never, {} as never, {} as never)

    const bad = await useCase.update("q1", scope, { leadId: "lead-outro-time" })
    expect(bad.isValid).toBe(false)
    expect(bad.errorMessages).toContain(PLAN_QUOTE_MESSAGES.LEAD_NOT_FOUND)

    const linked = await useCase.update("q1", scope, { leadId: "lead-1" })
    expect(linked.isValid).toBe(true)
    expect((linked.result as { leadId: string | null }).leadId).toBe("lead-1")
    expect((updatedData as { leadId?: string | null } | null)?.leadId).toBe("lead-1")

    const unlinked = await useCase.update("q1", scope, { leadId: null })
    expect(unlinked.isValid).toBe(true)
    expect((unlinked.result as { leadId: string | null }).leadId).toBeNull()
  })

  it("registra LeadActivity ao vincular lead e lista cotações via listByLead", async () => {
    const activities: Array<{ leadId: string; body: string; payload: Record<string, unknown> }> = []
    const quotes = {
      list: async () => [],
      findOwned: async () => ({
        id: "q1",
        nome: "Cotação Clínica",
        leadId: null,
        lead: null,
        state: stateWith([2, 0, 0, 0, 0, 0, 0, 0, 0, 0], ["abc"]),
        resumo: { min: 450, nops: 1, vidas: 2 },
        createdAt: new Date(),
        updatedAt: new Date(),
      }),
      create: async () => { throw new Error("não usado") },
      update: async (_id: string, data: Record<string, unknown>) => ({
        id: "q1",
        nome: "Cotação Clínica",
        leadId: (data.leadId as string | null) ?? null,
        lead: { id: "lead-1", name: "Maria", phone: "11999990000", email: null, leadCode: "L-1" },
        state: stateWith([2, 0, 0, 0, 0, 0, 0, 0, 0, 0], ["abc"]),
        resumo: { min: 450, nops: 1, vidas: 2 },
        createdAt: new Date(),
        updatedAt: new Date(),
      }),
      delete: async () => {},
      createShare: async () => { throw new Error("não usado") },
      findShareByToken: async () => null,
      findTeamLead: async () => ({ id: "lead-1" }),
      findLatestShareToken: async () => "tok-123",
      recordQuoteActivity: async (entry: { leadId: string; body: string; payload: Record<string, unknown> }) => {
        activities.push(entry)
        return { id: "act-1" }
      },
      listByLead: async () => [
        {
          id: "q1",
          nome: "Cotação Clínica",
          leadId: "lead-1",
          state: stateWith([2, 0, 0, 0, 0, 0, 0, 0, 0, 0], ["abc"]),
          resumo: { min: 450, nops: 1, vidas: 2 },
          owner: { id: "profile-1", fullName: "Corretor Teste" },
          shares: [{ token: "tok-123", createdAt: new Date() }],
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ],
    }
    const useCase = new PlanQuoteUseCase(quotes as never, {} as never, {} as never)

    const updated = await useCase.update("q1", scope, { leadId: "lead-1" })
    expect(updated.isValid).toBe(true)
    expect(activities).toHaveLength(1)
    expect(activities[0].leadId).toBe("lead-1")
    expect(activities[0].payload.kind).toBe("plan_quote")
    expect(activities[0].payload.shareToken).toBe("tok-123")

    const listed = await useCase.listByLead("team-1", "lead-1")
    expect(listed.isValid).toBe(true)
    const items = listed.result as Array<{ id: string; shareToken: string | null; ownerName: string | null }>
    expect(items).toHaveLength(1)
    expect(items[0].shareToken).toBe("tok-123")
    expect(items[0].ownerName).toBe("Corretor Teste")
  })
})
