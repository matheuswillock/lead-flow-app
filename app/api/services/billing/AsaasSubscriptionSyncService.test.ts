import { describe, expect, it } from "bun:test"
import type { AsaasSubscriptionSyncSnapshot } from "@/app/api/infra/data/repositories/billing/AsaasSubscriptionSyncRepository"
import type { RecurrenceSnapshot } from "@/lib/payment-provider/contracts"
import { AsaasSubscriptionSyncService } from "./AsaasSubscriptionSyncService"

// T-20.14 de [[20 — Assinaturas — Backend]] E4 (DA2): o sync lê a recorrência pela conta do ponteiro.
const recurrence: RecurrenceSnapshot = {
  externalId: "sub_1",
  status: "active",
  nextDueDate: "2027-02-09",
  cycle: "MONTHLY",
  startedAt: "2026-01-09",
  endsAt: null,
  paymentMethod: "OTHER",
  storedCardToken: null,
}

function setup(snapshot: Partial<AsaasSubscriptionSyncSnapshot> | null, current: RecurrenceSnapshot | null = recurrence) {
  const reads: Array<{ context: string; id: string }> = []
  const saves: unknown[][] = []
  const service = new AsaasSubscriptionSyncService({
    snapshots: {
      async getSyncSnapshot() {
        return snapshot
          ? {
              asaasSubscriptionId: "sub_1",
              hasPermanentSubscription: false,
              asaasSubscriptionAccount: "primary",
              isRoutedByProvider: false,
              isRecurrenceHandedOver: false,
              ...snapshot,
            }
          : null
      },
      async saveSyncData(...args) {
        saves.push(args)
      },
    },
    billingFor: (context) => ({
      async getRecurrence(id) {
        reads.push({ context, id })
        return current
      },
    }),
  })
  return { service, reads, saves }
}

describe("AsaasSubscriptionSyncService.syncFromAsaas", () => {
  it("conta já passada para o roteador: não consulta nem grava (a assinatura cancelada voltaria inativa e viraria canceled)", async () => {
    const { service, reads, saves } = setup({ isRoutedByProvider: true })

    expect(await service.syncFromAsaas("profile-routed")).toBeNull()
    expect(reads).toEqual([])
    expect(saves).toEqual([])
  })

  it("recorrência com a emissão parada pelo repasse no vencimento: não consulta nem grava", async () => {
    const { service, reads, saves } = setup({ isRecurrenceHandedOver: true })

    expect(await service.syncFromAsaas("profile-handed-over")).toBeNull()
    expect(reads).toEqual([])
    expect(saves).toEqual([])
  })

  it("controle negativo: conta sem provedor e sem repasse continua sincronizando", async () => {
    const { service, reads, saves } = setup({})

    expect(await service.syncFromAsaas("profile-legacy")).toBeInstanceOf(Date)
    expect(reads).toEqual([{ context: "primary", id: "sub_1" }])
    expect(saves).toHaveLength(1)
    expect(saves[0][3]).toMatchObject({
      subscriptionStatus: "active",
      subscriptionCycle: "MONTHLY",
      subscriptionNextDueDate: new Date("2027-02-09"),
    })
  })

  it("ponteiro da conta legacy consulta e grava com a conta legacy (achado P1 PRRT_...CUk4)", async () => {
    const { service, reads, saves } = setup({ asaasSubscriptionId: "sub_legacy_1", asaasSubscriptionAccount: "legacy" })

    await service.syncFromAsaas("profile-1")

    expect(reads).toEqual([{ context: "legacy", id: "sub_legacy_1" }])
    expect(saves[0].slice(0, 3)).toEqual(["profile-1", "sub_legacy_1", "legacy"])
  })

  it("recorrência encerrada vira canceled; desconhecida pelo provedor não grava nada", async () => {
    const ended = setup({}, { ...recurrence, status: "ended" })
    await ended.service.syncFromAsaas("profile-1")
    expect(ended.saves[0][3]).toMatchObject({ subscriptionStatus: "canceled" })

    const gone = setup({}, null)
    expect(await gone.service.syncFromAsaas("profile-1")).toBeNull()
    expect(gone.saves).toEqual([])
  })
})
