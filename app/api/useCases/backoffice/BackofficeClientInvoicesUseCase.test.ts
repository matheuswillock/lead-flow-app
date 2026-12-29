import { beforeEach, describe, expect, it, mock, spyOn } from "bun:test"
import type {
  AdhesionInvoiceRow,
  AdhesionPaymentRow,
  InvoiceEmailRow,
  PendingActionInvoiceRow,
  ProviderAttemptRow,
  PurchaseInvoiceRow,
  RenewalPaymentRow,
} from "@/app/api/infra/data/repositories/backoffice/ClientInvoicesRepository/IBackofficeClientInvoicesRepository"
import { AdhesionInvoiceSource } from "@/app/api/services/backofficeInvoices/AdhesionInvoiceSource"
import { ExternalSettlementInvoiceSource } from "@/app/api/services/backofficeInvoices/ExternalSettlementInvoiceSource"
import {
  EmailInvoiceNotificationSource,
  type InvoiceNotificationSource,
} from "@/app/api/services/backofficeInvoices/InvoiceNotificationSource"
import { PendingActionInvoiceSource } from "@/app/api/services/backofficeInvoices/PendingActionInvoiceSource"
import { ProviderChargeInvoiceSource } from "@/app/api/services/backofficeInvoices/ProviderChargeInvoiceSource"
import { PurchaseInvoiceSource } from "@/app/api/services/backofficeInvoices/PurchaseInvoiceSource"
import { RenewalInvoiceSource } from "@/app/api/services/backofficeInvoices/RenewalInvoiceSource"
import type { ProviderCharge } from "@/lib/payment-provider/contracts"
import { BackofficeClientInvoicesUseCase } from "./BackofficeClientInvoicesUseCase"

// A CI não carrega .env: sem isto, montar a URL do app falha antes do que se quer testar.
mock.module("@/lib/utils/app-url", () => ({ getFullUrl: (path: string) => `https://app.example.com${path}` }))

const NOW = new Date("2026-06-15T15:00:00.000Z")
const MASTER_ID = "master-1"
const PROVIDER = "OUTRO_PSP"

const attemptRow = {
  amountCents: 10_000,
  provider: PROVIDER,
  providerAttemptId: null,
  providerExternalId: null,
  paymentInstructions: { method: "PIX" },
  failureReason: null,
  confirmedAt: null,
  completedAt: null,
  createdAt: new Date("2026-06-01T12:00:00.000Z"),
}

const adhesionPayment = (over: Partial<AdhesionPaymentRow>): AdhesionPaymentRow => ({
  ...attemptRow,
  id: "adh-pay-1",
  status: "completed",
  ledgerInstallmentIndexes: [],
  ...over,
})

const adhesion = (over: Partial<AdhesionInvoiceRow>): AdhesionInvoiceRow => ({
  id: "adh-1",
  productName: "Plano Anual",
  status: "paid",
  totalAmount: 100,
  installmentLedger: [],
  legacyChargeId: null,
  paidAt: null,
  canceledAt: null,
  createdAt: new Date("2026-06-01T12:00:00.000Z"),
  payments: [],
  ...over,
})

const renewal = (over: Partial<RenewalPaymentRow>): RenewalPaymentRow => ({
  ...attemptRow,
  id: "ren-1",
  status: "pending",
  accountId: MASTER_ID,
  teamId: null,
  cycle: "monthly",
  externalPayment: null,
  ...over,
})

const purchase = (over: Partial<PurchaseInvoiceRow>): PurchaseInvoiceRow => ({
  id: "pur-1",
  profileId: MASTER_ID,
  teamId: "team-1",
  productSlug: "email-credits",
  status: "awaiting_payment",
  billingType: "PIX",
  amount: 40,
  description: null,
  metadata: null,
  legacyChargeId: null,
  paidAt: null,
  createdAt: new Date("2026-06-02T12:00:00.000Z"),
  ...over,
})

const pendingAction = (over: Partial<PendingActionInvoiceRow>): PendingActionInvoiceRow => ({
  id: "act-1",
  masterId: MASTER_ID,
  actionType: "add_user",
  status: "pending",
  paymentId: null,
  provider: PROVIDER,
  payload: { totalCharge: 50, billingType: "PIX", profileName: "Ana", profileEmail: "ana@example.com" },
  createdAt: new Date("2026-06-03T12:00:00.000Z"),
  updatedAt: new Date("2026-06-03T12:00:00.000Z"),
  ...over,
})

const charge = (over: Partial<ProviderCharge>): ProviderCharge => ({
  externalId: "ch-1",
  displayNumber: "123",
  status: "OPEN",
  method: "BOLETO",
  amountInCents: 7_000,
  netAmountInCents: null,
  originalAmountInCents: null,
  interestInCents: null,
  description: "Mensalidade",
  createdOn: "2026-06-01",
  dueOn: "2026-06-20",
  paidOn: null,
  confirmedOn: null,
  installmentNumber: null,
  reference: null,
  recurrenceId: "sub-1",
  paymentUrl: null,
  bankSlipUrl: null,
  receiptUrl: null,
  ...over,
})

type Data = {
  adhesions?: AdhesionInvoiceRow[]
  renewals?: RenewalPaymentRow[]
  purchases?: PurchaseInvoiceRow[]
  actions?: PendingActionInvoiceRow[]
  /** Uma entrada por conta remota; `Error` simula conta que não responde. */
  accounts?: Array<ProviderCharge[] | Error>
  settledCharges?: Array<Record<string, unknown>>
  attempts?: ProviderAttemptRow[]
  emails?: InvoiceEmailRow[]
  extraChannels?: InvoiceNotificationSource[]
}

function makeUseCase(data: Data) {
  const listProviderAttempts = mock(async () => data.attempts ?? [])
  const listEmails = mock(async () => data.emails ?? [])
  const accounts = data.accounts ?? []
  const historyOf = (index: number) => {
    const charges = accounts[index]
    return {
      async listCustomerCharges() {
        if (charges instanceof Error) throw charges
        return charges
      },
      async getCustomerCharge({ externalId }: { externalId: string }) {
        if (charges instanceof Error) throw charges
        return charges.find((item) => item.externalId === externalId) ?? null
      },
    }
  }
  const useCase = new BackofficeClientInvoicesUseCase({
    now: () => NOW,
    masters: {
      findMasterUserBillingById: async (id: string) =>
        id === MASTER_ID ? ({ id, email: "dono@example.com", fullName: "Dono" } as never) : null,
    },
    attempts: { listProviderAttempts },
    sources: [
      new ProviderChargeInvoiceSource({
        findCustomer: async () => ({
          adhesions: data.adhesions ?? [],
          accounts: accounts.map((_, index) => ({
            provider: PROVIDER as never,
            externalAccountContext: String(index),
            customerId: `cus-${index}`,
          })),
        }),
        resolveHistory: ({ externalAccountContext }) => historyOf(Number(externalAccountContext)),
      }),
      new AdhesionInvoiceSource({ listAdhesions: async () => data.adhesions ?? [] }),
      new RenewalInvoiceSource({ listRenewals: async () => data.renewals ?? [] }),
      new PurchaseInvoiceSource({ listPurchases: async () => data.purchases ?? [] }),
      new PendingActionInvoiceSource({ listPendingActions: async () => data.actions ?? [] }),
      new ExternalSettlementInvoiceSource({
        listChangeOrderEvents: async () => [],
        listProviderCharges: async () => (data.settledCharges ?? []) as never,
      }),
    ],
    notificationSources: [new EmailInvoiceNotificationSource({ listEmails }), ...(data.extraChannels ?? [])],
  })
  return { useCase, listProviderAttempts, listEmails }
}

async function list(data: Data, options: Record<string, unknown> = {}) {
  const output = await makeUseCase(data).useCase.list(MASTER_ID, { page: 1, pageSize: 50, ...options })
  expect(output.isValid).toBe(true)
  return output.result
}

const ids = (result: { items: Array<{ id: string }> }) => result.items.map((item) => item.id)

beforeEach(() => {
  spyOn(console, "error").mockImplementation(() => {})
})

describe("BackofficeClientInvoicesUseCase.list", () => {
  it("mostra adesão e renovação pagas de cliente sem cadastro em provedor remoto", async () => {
    const result = await list({
      adhesions: [adhesion({ payments: [adhesionPayment({ confirmedAt: new Date("2026-06-01T13:00:00Z") })] })],
      renewals: [renewal({ status: "completed", confirmedAt: new Date("2026-06-10T13:00:00Z") })],
    })

    expect(ids(result)).toEqual(["renewal:ren-1", "adhesion:adh-1"])
    expect(result.summary).toEqual({ charged: 2, upcoming: 0, overdue: 0, closed: 0 })
    expect(result.items.every((item: { provider: string }) => item.provider === PROVIDER)).toBe(true)
    expect(result.incompleteSources).toEqual([])
  })

  it("reúne tentativas da mesma renovação numa fatura só", async () => {
    const result = await list({
      renewals: [
        renewal({ id: "ren-1", status: "failed", createdAt: new Date("2026-05-01T12:00:00Z") }),
        renewal({ id: "ren-2", status: "completed", createdAt: new Date("2026-05-02T12:00:00Z") }),
        renewal({ id: "ren-3", status: "failed", createdAt: new Date("2026-06-02T12:00:00Z") }),
      ],
    })

    expect(ids(result)).toEqual(["renewal:ren-3", "renewal:ren-2"])
    expect(result.items.map((item: { status: string }) => item.status)).toEqual(["REFUSED", "PAID"])
    expect(result.items.map((item: { actions: { canMarkPaidExternally: boolean } }) => item.actions.canMarkPaidExternally)).toEqual([true, false])
  })

  it("trata PIX pendente vencido como expirado e o ainda válido como a vencer", async () => {
    const withExpiry = (expiresAt: string) => [renewal({ paymentInstructions: { brCode: "x", expiresAt } })]

    const expired = await list({ renewals: withExpiry("2026-06-15T14:59:00.000Z") })
    const open = await list({ renewals: withExpiry("2026-06-16T12:00:00.000Z") })

    expect(expired.items[0]).toMatchObject({ status: "EXPIRED", statusGroup: "closed", billingType: "PIX" })
    expect(open.items[0]).toMatchObject({ status: "UPCOMING", dueDate: "2026-06-16" })
  })

  it("mostra cada parcela da adesão: paga, vencida e a vencer", async () => {
    const entry = (index: number, over = {}) => ({
      index,
      amount: 30,
      paymentSource: "PROVIDER",
      status: "pending",
      provider: null,
      externalId: null,
      paidAt: null,
      ...over,
    })
    const result = await list({
      adhesions: [
        adhesion({
          createdAt: new Date("2026-05-01T12:00:00Z"),
          installmentLedger: [
            entry(0, { status: "paid", paymentSource: "EXTERNAL", paidAt: "2026-05-01T12:00:00.000Z" }),
            entry(1),
            entry(2),
          ],
        }),
      ],
    })

    const byId = Object.fromEntries(result.items.map((item: { id: string; status: string }) => [item.id, item.status]))
    expect(byId).toEqual({
      "adhesion-ledger:adh-1:0": "PAID_EXTERNALLY",
      "adhesion-ledger:adh-1:1": "OVERDUE",
      "adhesion-ledger:adh-1:2": "UPCOMING",
    })
  })

  it("lista add-ons cancelados e reconhece o pago pelo provedor atual", async () => {
    const result = await list({
      actions: [
        pendingAction({ id: "act-paid", status: "applied" }),
        pendingAction({ id: "act-canceled", status: "canceled" }),
        pendingAction({ id: "act-free", status: "applied", provider: null }),
        pendingAction({ id: "act-zero", payload: { totalCharge: 0 } }),
      ],
    })

    const byId = Object.fromEntries(result.items.map((item: { id: string; status: string }) => [item.id, item.status]))
    expect(byId).toEqual({
      "pending-action-act-paid": "PAID",
      "pending-action-act-canceled": "CANCELED",
      "pending-action-act-free": "WAIVED",
    })
  })

  it("não repete a dívida vista por duas origens e deixa a baixa externa vencer", async () => {
    const result = await list({
      accounts: [
        [
          charge({ externalId: "ch-action", reference: "pending-action-act-1" }),
          charge({ externalId: "ch-settled", status: "CANCELED" }),
        ],
      ],
      actions: [pendingAction({ id: "act-1", paymentId: "ch-action" })],
      settledCharges: [
        {
          asaasPaymentId: "ch-settled",
          asaasSubscriptionId: "sub-1",
          amount: 70,
          dueDate: new Date("2026-06-20T00:00:00Z"),
          description: "Mensalidade",
          reference: "TED-1",
          proofUrl: null,
          operatorId: "op-1",
          paidAt: new Date("2026-06-14T12:00:00Z"),
          createdAt: new Date("2026-06-14T12:00:00Z"),
        },
      ],
    })

    expect(result.items).toHaveLength(2)
    expect(ids(result)).toContain("ch-action")
    expect(result.summary).toMatchObject({ charged: 1, upcoming: 1 })
  })

  it("mantém a ação pendente visível quando a cobrança antiga dela foi cancelada", async () => {
    const result = await list({
      accounts: [[charge({ externalId: "ch-old", status: "CANCELED", reference: "pending-action-act-1" })]],
      actions: [pendingAction({ id: "act-1", paymentId: null })],
    })

    expect(ids(result).sort()).toEqual(["ch-old", "pending-action-act-1"])
  })

  it("isola a conta que não responde e avisa que a lista está incompleta", async () => {
    const result = await list({
      accounts: [new Error("provedor fora do ar"), [charge({ externalId: "ch-ok" })]],
      renewals: [renewal({ status: "completed" })],
    })

    expect(ids(result).sort()).toEqual(["ch-ok", "renewal:ren-1"])
    expect(result.incompleteSources).toEqual(["provider_charges"])
  })

  it("filtra por situação e período e pagina o resultado filtrado", async () => {
    const renewals = Array.from({ length: 7 }, (_, index) =>
      renewal({ id: `ren-${index}`, status: "completed", createdAt: new Date(Date.UTC(2026, 5, index + 1, 12)) })
    )
    const data = {
      renewals,
      actions: [
        pendingAction({ id: "act-canceled", status: "canceled" }),
        pendingAction({ id: "act-old", status: "canceled", createdAt: new Date("2026-01-01T12:00:00Z") }),
      ],
    }

    const paid = await list(data, { status: "paid", pageSize: 5, page: 2 })
    const closed = await list(data, { status: "closed", period: "30d" })

    expect(ids(paid)).toEqual(["renewal:ren-1", "renewal:ren-0"])
    expect(paid.pagination).toMatchObject({ page: 2, totalItems: 7, totalPages: 2, hasNextPage: false })
    expect(ids(closed)).toEqual(["pending-action-act-canceled"])
    expect(closed.filters).toEqual({ status: "closed", period: "30d" })
  })

  it("recusa cliente inexistente", async () => {
    const output = await makeUseCase({}).useCase.list("outro", { page: 1, pageSize: 10 })
    expect(output.isValid).toBe(false)
    expect(output.errorMessages).toEqual(["Usuário master não encontrado"])
  })
})

describe("BackofficeClientInvoicesUseCase.getById", () => {
  it("abre a fatura pelo id de qualquer tentativa agrupada", async () => {
    const { useCase } = makeUseCase({
      renewals: [
        renewal({ id: "ren-1", status: "failed", createdAt: new Date("2026-05-01T12:00:00Z") }),
        renewal({ id: "ren-2", status: "completed", createdAt: new Date("2026-05-02T12:00:00Z") }),
      ],
    })

    const output = await useCase.getById(MASTER_ID, "renewal:ren-1")

    expect(output.result).toMatchObject({ id: "renewal:ren-2", status: "PAID", customerName: "Dono" })
  })

  it("procura a cobrança nas demais contas quando a primeira falha", async () => {
    const { useCase } = makeUseCase({ accounts: [new Error("fora"), [charge({ externalId: "ch-9" })]] })
    const output = await useCase.getById(MASTER_ID, "ch-9")
    expect(output.result).toMatchObject({
      id: "ch-9",
      source: "provider",
      actions: { canEdit: true, canCancel: true, canMarkPaidExternally: true, canNotify: true },
    })
  })

  it("não encontra fatura de outro cliente nem confunde provedor fora do ar com inexistente", async () => {
    const missing = await makeUseCase({ accounts: [[]] }).useCase.getById(MASTER_ID, "ch-alheia")
    const down = await makeUseCase({ accounts: [new Error("fora")] }).useCase.getById(MASTER_ID, "ch-1")

    expect(missing.errorMessages).toEqual(["Fatura não encontrada"])
    expect(down.errorMessages).toEqual(["Erro ao carregar detalhes da fatura"])
  })
})

describe("BackofficeClientInvoicesUseCase.list — período", () => {
  it("não mistura vencimentos futuros nos últimos dias nem outro mês no mês atual", async () => {
    const accounts = [
      ["2026-05-31", "2026-06-10", "2026-06-15", "2026-06-16", "2026-06-30", "2026-07-01"].map((dueOn) =>
        charge({ externalId: dueOn, dueOn })
      ),
    ]

    expect(ids(await list({ accounts }, { period: "7d" })).sort()).toEqual(["2026-06-10", "2026-06-15"])
    expect(ids(await list({ accounts }, { period: "this_month" })).sort()).toEqual([
      "2026-06-10",
      "2026-06-15",
      "2026-06-16",
      "2026-06-30",
    ])
    expect(ids(await list({ accounts }))).toHaveLength(6)
  })
})

describe("BackofficeClientInvoicesUseCase.getHistory", () => {
  const email: InvoiceEmailRow = {
    id: "mail-1",
    recipientEmail: "dono@example.com",
    subject: "Cobrança pendente",
    status: "delivered",
    errorMessage: null,
    sentAt: new Date("2026-06-04T12:00:00Z"),
    createdAt: new Date("2026-06-04T11:59:00Z"),
    events: [{ id: "ev-1", type: "delivered", occurredAt: new Date("2026-06-04T12:01:00Z") }],
  }

  it("junta tentativas, avisos e baixa do mais recente ao mais antigo", async () => {
    const { useCase, listEmails, listProviderAttempts } = makeUseCase({
      renewals: [
        renewal({ id: "ren-1", status: "failed", failureReason: "Cartão recusado" }),
        renewal({
          id: "ren-2",
          status: "completed",
          failureReason: "Saldo insuficiente",
          createdAt: new Date("2026-06-05T12:00:00Z"),
          externalPayment: {
            reference: "TED-9",
            proofUrl: "https://app.example.com/proof",
            operatorId: "op-1",
            paidAt: "2026-06-06T12:00:00.000Z",
          },
        }),
      ],
      emails: [email],
    })

    const output = await useCase.getHistory(MASTER_ID, "renewal:ren-2")

    expect(output.result.events.map((event: { kind: string; id: string }) => [event.kind, event.id])).toEqual([
      ["external_payment", "external-payment:renewal:ren-2"],
      ["attempt", "ren-2"],
      ["notification", "mail-1"],
      ["attempt", "ren-1"],
    ])
    // Quem quitou foi a baixa: a tentativa no provedor continua recusada.
    expect(output.result.events[1]).toMatchObject({ status: "REFUSED", failureReason: "Saldo insuficiente" })
    expect(output.result.events.at(-1)).toMatchObject({ status: "REFUSED", failureReason: "Cartão recusado" })
    expect(listEmails).toHaveBeenCalledWith({ profileId: MASTER_ID, sourceIds: ["ren-1", "ren-2"], limit: 100 })
    expect(listProviderAttempts.mock.calls[0]).toEqual([
      [
        { tenantId: MASTER_ID, ownerType: "BILLING_GRACE_PAYMENT", ownerId: "ren-1" },
        { tenantId: MASTER_ID, ownerType: "BILLING_GRACE_PAYMENT", ownerId: "ren-2" },
      ],
    ] as never)
  })

  it("lista cada nova tentativa da sessão do provedor sem repetir a que o registro local já descreve", async () => {
    const providerAttempt = (id: string, over: Partial<ProviderAttemptRow> = {}): ProviderAttemptRow => ({
      id,
      ownerType: "PENDING_ACTION_ADDON",
      ownerId: "act-1",
      provider: PROVIDER,
      environment: "DEV",
      externalAccountContext: "ctx",
      status: "FAILED",
      externalId: null,
      unknownReason: null,
      paymentInstructions: { method: "CARD" },
      createdAt: new Date("2026-06-04T12:00:00Z"),
      updatedAt: new Date("2026-06-04T12:00:00Z"),
      ...over,
    })
    const addOn = makeUseCase({
      actions: [pendingAction({})],
      attempts: [providerAttempt("a-1"), providerAttempt("a-2", { status: "CONFIRMED" })],
    })
    const local = makeUseCase({
      renewals: [renewal({ id: "ren-1", status: "failed" })],
      attempts: [providerAttempt("a-1", { ownerId: "ren-1" }), providerAttempt("a-2", { ownerId: "ren-1" })],
    })

    const addOnHistory = await addOn.useCase.getHistory(MASTER_ID, "pending-action-act-1")
    const localHistory = await local.useCase.getHistory(MASTER_ID, "renewal:ren-1")

    expect(addOnHistory.result.events.map((event: { status: string }) => event.status).sort()).toEqual(["PAID", "REFUSED"])
    expect(localHistory.result.events.map((event: { id: string }) => event.id).sort()).toEqual(["a-1", "ren-1"])
  })

  it("aceita canal novo sem mudar o caso de uso e isola o canal que falha", async () => {
    const { useCase } = makeUseCase({
      renewals: [renewal({})],
      extraChannels: [
        {
          channel: "whatsapp",
          list: async () => [
            {
              id: "wa-1",
              channel: "whatsapp",
              title: "Lembrete",
              recipient: "+55 11 90000-0000",
              status: "read",
              failureReason: null,
              occurredAt: "2026-06-10T12:00:00.000Z",
              updates: [],
            },
          ],
        },
        { channel: "sms", list: async () => Promise.reject(new Error("fora")) },
      ],
    })

    const output = await useCase.getHistory(MASTER_ID, "renewal:ren-1")

    expect(output.result.events[0]).toMatchObject({ kind: "notification", channel: "whatsapp" })
    expect(output.result.incompleteChannels).toEqual(["sms"])
  })

  it("não expõe histórico de fatura que não é do cliente", async () => {
    const { useCase, listEmails } = makeUseCase({ accounts: [[]] })
    const output = await useCase.getHistory(MASTER_ID, "renewal:de-outro")
    expect(output.errorMessages).toEqual(["Fatura não encontrada"])
    expect(listEmails).not.toHaveBeenCalled()
  })
})
