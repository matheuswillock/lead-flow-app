import { describe, expect, it } from "bun:test"
import type { RecurringBillingCapability, RecurringCharge } from "@/lib/payment-provider/contracts"
import {
  LegacyRecurrenceCutoverUseCase,
  type LegacyRecurrenceCandidate,
  type LegacyRecurrenceCutoverStore,
} from "./LegacyRecurrenceCutoverUseCase"

// 2027-01-10 12:00 em São Paulo.
const NOW = new Date("2027-01-10T15:00:00.000Z")
// Provedor que não é o vigente: prova que nada presume o provedor atual.
const ACTIVE_PROVIDER = "OUTRO_PSP"

type Row = { -readonly [Key in keyof LegacyRecurrenceCandidate]: LegacyRecurrenceCandidate[Key] } & {
  lease: string | null
  nextCheckOn: string | null
  error: string | null
}

function createStore(rows: LegacyRecurrenceCandidate[], calls: string[]) {
  const table = new Map<string, Row>(
    rows.map((row) => [row.profileId, { ...row, lease: null, nextCheckOn: null, error: null }]),
  )
  const store: LegacyRecurrenceCutoverStore = {
    async listDue({ limit, afterProfileId }) {
      return [...table.values()]
        .filter((row) => !row.routedCycleKey || !row.notifiedAt)
        .filter((row) => !afterProfileId || row.profileId > afterProfileId)
        .slice(0, limit)
    },
    async acquireLease(candidate, owner) {
      const row = table.get(candidate.profileId)!
      if (row.lease) return false
      row.lease = owner
      return true
    },
    async releaseLease(profileId, owner, outcome) {
      const row = table.get(profileId)!
      if (row.lease !== owner) throw new Error("lease de outro dono")
      row.lease = null
      if (outcome.nextCheckOn !== undefined) row.nextCheckOn = outcome.nextCheckOn
      row.error = outcome.error ?? null
    },
    async markStopped(profileId) {
      table.get(profileId)!.stoppedAt ??= NOW
    },
    async routeOwedCycle(profileId, input) {
      calls.push(`route:${input.provider}:${input.cycleKey}`)
      table.get(profileId)!.routedCycleKey = input.cycleKey
    },
    async markNotified(profileId) {
      table.get(profileId)!.notifiedAt = NOW
    },
  }
  return { store, table }
}

function createBilling(
  charges: RecurringCharge[],
  calls: string[],
  options: { paidDuringCancel?: string; ignoredCancel?: string } = {},
) {
  const billing: RecurringBillingCapability = {
    async getRecurrence(id) {
      return {
        externalId: id,
        status: "ended",
        nextDueDate: "2027-02-09",
        cycle: "MONTHLY",
        startedAt: null,
        endsAt: null,
        paymentMethod: "OTHER",
        storedCardToken: null,
      }
    },
    async listRecurrenceCharges() {
      return charges.map((charge) => ({ ...charge }))
    },
    async stopRecurrence(id) {
      calls.push(`stop:${id}`)
    },
    async cancelCharge(id) {
      if (options.paidDuringCancel === id) {
        const index = charges.findIndex((charge) => charge.externalId === id)
        charges[index] = { ...charges[index], status: "PAID" }
        calls.push(`cancel-refused:${id}`)
        return false
      }
      calls.push(`cancel:${id}`)
      if (options.ignoredCancel === id) return true
      const index = charges.findIndex((charge) => charge.externalId === id)
      charges[index] = { ...charges[index], status: "CLOSED" }
      return true
    },
  }
  return billing
}

const candidate = (overrides: Partial<LegacyRecurrenceCandidate> = {}): LegacyRecurrenceCandidate => ({
  profileId: "profile-1",
  recurrenceId: "rec-1",
  externalAccountContext: "primary",
  observedFrom: "2027-01-01",
  stoppedAt: null,
  routedCycleKey: null,
  notifiedAt: null,
  ...overrides,
})

function setup(input: {
  charges: RecurringCharge[]
  rows?: LegacyRecurrenceCandidate[]
  enabled?: boolean
  paidDuringCancel?: string
  ignoredCancel?: string
  selectActiveProvider?: () => Promise<string>
}) {
  const calls: string[] = []
  const { store, table } = createStore(input.rows ?? [candidate()], calls)
  const billing = createBilling(input.charges, calls, {
    paidDuringCancel: input.paidDuringCancel,
    ignoredCancel: input.ignoredCancel,
  })
  const useCase = new LegacyRecurrenceCutoverUseCase({
    isEnabled: () => input.enabled ?? true,
    store,
    billingFor: () => billing,
    selectActiveProvider: input.selectActiveProvider ?? (async () => ACTIVE_PROVIDER),
    notifyMaster: async (profileId) => {
      calls.push(`notify:${profileId}`)
      return "sent"
    },
    graceDays: 5,
    newLeaseOwner: () => "run-1",
  })
  return { useCase, calls, table }
}

const due = (id: string, dueDate: string, status: RecurringCharge["status"] = "OPEN"): RecurringCharge => ({
  externalId: id,
  dueDate,
  status,
})

describe("LegacyRecurrenceCutoverUseCase", () => {
  it("no vencimento sem pagamento, para a recorrência antiga, cancela as cobranças em aberto e só então passa o ciclo ao provedor ativo", async () => {
    const { useCase, calls, table } = setup({
      charges: [due("c-dez", "2026-12-09", "PAID"), due("c-jan", "2027-01-09"), due("c-fev", "2027-02-09")],
    })

    const output = await useCase.execute(NOW)

    expect(output.isValid).toBe(true)
    expect(calls).toEqual([
      "stop:rec-1",
      "cancel:c-jan",
      "cancel:c-fev",
      `route:${ACTIVE_PROVIDER}:2027-01-09`,
      "notify:profile-1",
    ])
    const row = table.get("profile-1")!
    expect(row.routedCycleKey).toBe("2027-01-09")
    expect(row.notifiedAt).not.toBeNull()
    expect(row.lease).toBeNull()
  })

  it("não cobra duas vezes: ciclo pago no provedor antigo não é repassado, só a emissão para", async () => {
    const { useCase, calls, table } = setup({
      charges: [due("c-jan", "2027-01-09", "PAID"), due("c-fev", "2027-02-09")],
    })

    await useCase.execute(NOW)

    expect(calls).toEqual(["stop:rec-1"])
    expect(table.get("profile-1")!.routedCycleKey).toBeNull()
    expect(table.get("profile-1")!.nextCheckOn).toBe("2027-02-10")
  })

  it("não cobra duas vezes: pagamento no provedor antigo durante o corte cancela o repasse sem tocar as cobranças seguintes", async () => {
    const { useCase, calls, table } = setup({
      charges: [due("c-jan", "2027-01-09"), due("c-fev", "2027-02-09")],
      paidDuringCancel: "c-jan",
    })

    const output = await useCase.execute(NOW)

    expect(output.isValid).toBe(true)
    expect(calls).toEqual(["stop:rec-1", "cancel-refused:c-jan"])
    expect(table.get("profile-1")!.routedCycleKey).toBeNull()
  })

  it("não cobra duas vezes: cobrança que segue em aberto no antigo depois do cancelamento bloqueia o repasse", async () => {
    const { useCase, calls, table } = setup({ charges: [due("c-jan", "2027-01-09")], ignoredCancel: "c-jan" })

    const output = await useCase.execute(NOW)

    expect(output.isValid).toBe(false)
    expect(calls).toEqual(["stop:rec-1", "cancel:c-jan"])
    expect(table.get("profile-1")!.routedCycleKey).toBeNull()
  })

  it("é idempotente por assinatura e ciclo: a segunda execução não cancela, não repassa nem avisa de novo", async () => {
    const { useCase, calls } = setup({ charges: [due("c-jan", "2027-01-09")] })

    await useCase.execute(NOW)
    await useCase.execute(NOW)

    expect(calls.filter((call) => call.startsWith("route:"))).toHaveLength(1)
    expect(calls.filter((call) => call.startsWith("notify:"))).toHaveLength(1)
    expect(calls.filter((call) => call.startsWith("stop:"))).toHaveLength(1)
  })

  it("marca de parada gravada sem confirmação do provedor: a parada é refeita antes do repasse", async () => {
    const { useCase, calls } = setup({
      charges: [due("c-jan", "2027-01-09")],
      rows: [candidate({ stoppedAt: NOW })],
    })

    await useCase.execute(NOW)

    expect(calls).toEqual(["stop:rec-1", "cancel:c-jan", `route:${ACTIVE_PROVIDER}:2027-01-09`, "notify:profile-1"])
  })

  it("repassada sem aviso enviado só refaz o aviso", async () => {
    const { useCase, calls } = setup({
      charges: [due("c-jan", "2027-01-09", "CLOSED")],
      rows: [candidate({ stoppedAt: NOW, routedCycleKey: "2027-01-09" })],
    })

    await useCase.execute(NOW)

    expect(calls).toEqual(["notify:profile-1"])
  })

  it("respeita o lease de outra execução", async () => {
    const { useCase, calls, table } = setup({ charges: [due("c-jan", "2027-01-09")] })
    table.get("profile-1")!.lease = "outra-execucao"

    const output = await useCase.execute(NOW)

    expect(calls).toEqual([])
    expect(output.result).toMatchObject({ skipped: 1 })
  })

  it("antes do vencimento não toca o provedor antigo: nem para a recorrência nem cancela", async () => {
    const { useCase, calls, table } = setup({
      charges: [due("c-dez", "2026-12-10", "PAID"), due("c-jan", "2027-01-10")],
    })

    await useCase.execute(NOW)

    expect(calls).toEqual([])
    expect(table.get("profile-1")!.stoppedAt).toBeNull()
    expect(table.get("profile-1")!.nextCheckOn).toBe("2027-01-11")
  })

  it("provedor ativo indisponível: não cancela nada no antigo, não cai para ele e falha para alertar", async () => {
    const { useCase, calls, table } = setup({
      charges: [due("c-jan", "2027-01-09")],
      selectActiveProvider: async () => {
        throw new Error("PROVIDER_NOT_AVAILABLE")
      },
    })

    const output = await useCase.execute(NOW)

    expect(output.isValid).toBe(false)
    expect(calls).toEqual([])
    expect(table.get("profile-1")!.routedCycleKey).toBeNull()
    expect(table.get("profile-1")!.error).toContain("PROVIDER_NOT_AVAILABLE")
    expect(table.get("profile-1")!.lease).toBeNull()
  })

  it("desligado pelo kill switch, não toca o provedor antigo nem a conta", async () => {
    const { useCase, calls } = setup({ charges: [due("c-jan", "2027-01-09")], enabled: false })

    const output = await useCase.execute(NOW)

    expect(output.isValid).toBe(true)
    expect(calls).toEqual([])
  })
})
