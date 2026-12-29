import { beforeEach, describe, expect, it, mock, spyOn } from "bun:test"
import { listProofUrls, readExternalPaymentRecord, type ExternalPaymentRecord } from "@/lib/billing/external-payment"
import { Output } from "@/lib/output"

// A CI não carrega .env: sem isto, montar a URL do app falha antes do que se quer testar.
mock.module("@/lib/utils/app-url", () => ({ getFullUrl: (path: string) => `https://app.example.com${path}` }))

const { BackofficeInvoiceExternalPaymentUseCase } = await import("./BackofficeInvoiceExternalPaymentUseCase")

const NOW = new Date("2026-06-15T15:00:00.000Z")
const actor = { profileId: "op-1", backofficeUserId: "bo-1", backofficeEmail: "op@example.com" }
const ok = (result: unknown = {}) => new Output(true, [], [], result)
const refused = (message: string) => new Output(false, [], [message], null)
const pdf = (bytes = 8) => new File([new Uint8Array(bytes)], "recibo.pdf", { type: "application/pdf" })

const renewal = (over: Record<string, unknown> = {}) => ({
  id: "ren-1",
  accountId: "master-1",
  teamId: "team-1",
  status: "pending",
  amountCents: 15_000,
  externalPayment: null,
  createdAt: new Date("2026-06-01T12:00:00Z"),
  ...over,
})

const attempt = (over: Record<string, unknown> = {}) => ({
  id: "at-1",
  provider: "OUTRO_PSP",
  environment: "DEV",
  externalAccountContext: "ctx",
  externalId: "ext-1",
  status: "PENDING",
  paymentInstructions: { method: "PIX" },
  ...over,
})

function makeSetup(over: Record<string, unknown> = {}) {
  const deps = {
    listRenewals: mock(async () => [renewal()] as unknown[]),
    listAdhesions: mock(async () => [] as unknown[]),
    listPurchases: mock(async () => [] as unknown[]),
    listProviderAttempts: mock(async () => [] as unknown[]),
    recordExternalPayment: mock(async () => ({ id: "ren-1" }) as unknown),
    queryProviderStatus: mock(async () => ({ status: "EXPIRED" })),
    settleRenewal: mock(async () => {}),
    settleInstallment: mock(async () => ({ ok: true as const })),
    supersedePendingAdhesionPayments: mock(async () => {}),
    applyPurchase: mock(async () => ok({ checkoutId: "pur-1", amount: 40 })),
    notifySale: mock(async () => {}),
    upload: mock(async () => ({ success: true as const, fileName: "comprovante-1.pdf" }) as unknown),
    createDownloadUrl: mock(async () => "https://storage.example.com/signed" as string | null),
    markRemote: mock(async () => ok({ id: "remote" })),
    ...over,
  }
  const useCase = new BackofficeInvoiceExternalPaymentUseCase({
    proofs: { upload: deps.upload, createDownloadUrl: deps.createDownloadUrl } as never,
    platformUsers: { markMasterUserInvoicePaidExternally: deps.markRemote },
    localInvoices: {
      invoices: deps as never,
      renewals: { recordExternalPayment: deps.recordExternalPayment } as never,
      queryProviderStatus: deps.queryProviderStatus,
      settleRenewal: deps.settleRenewal,
      settleInstallment: deps.settleInstallment,
      supersedePendingAdhesionPayments: deps.supersedePendingAdhesionPayments,
      applyPurchase: deps.applyPurchase,
      findBuyerEmail: async () => "dono@example.com",
      notifySale: deps.notifySale,
      now: () => NOW,
    },
  })
  const markPaid = (invoiceId: string, input: Record<string, unknown> = {}) =>
    useCase.markPaid("master-1", invoiceId, { reference: "TED-1", ...input }, actor)
  return { deps, useCase, markPaid }
}

beforeEach(() => {
  spyOn(console, "error").mockImplementation(() => {})
  spyOn(console, "info").mockImplementation(() => {})
})

describe("baixa externa de renovação", () => {
  it("aponta o comprovante, registra a baixa e liquida pelo mesmo caminho do webhook", async () => {
    const { deps, markPaid } = makeSetup()

    const output = await markPaid("renewal:ren-1", { proofFileNames: ["comprovante-1.pdf"] })

    expect(output.isValid).toBe(true)
    expect(deps.recordExternalPayment.mock.calls[0] as unknown[]).toEqual([
      "ren-1",
      {
        reference: "TED-1",
        proofUrl: expect.stringMatching(
          /^https?:\/\/.+\/api\/q\/backoffice\/platform-users\/master-1\/payment-proofs\/comprovante-1\.pdf$/
        ),
        operatorId: "op-1",
        paidAt: NOW.toISOString(),
      },
    ])
    expect(deps.settleRenewal.mock.calls[0] as unknown[]).toEqual([
      {
        ownerId: "ren-1",
        externalId: "TED-1",
        amountInCents: 15_000,
        paidAt: NOW,
        audit: { actorProfileId: "op-1", source: "backoffice" },
      },
    ])
  })

  it("não dá baixa com cobrança aberta ou paga no provedor", async () => {
    for (const status of ["PENDING", "UNKNOWN", "CONFIRMED"]) {
      const { deps, markPaid } = makeSetup({
        listProviderAttempts: mock(async () => [attempt()]),
        queryProviderStatus: mock(async () => ({ status })),
      })

      const output = await markPaid("renewal:ren-1", { proofFileNames: ["comprovante-1.pdf"] })

      expect(output.isValid).toBe(false)
      expect(deps.recordExternalPayment).not.toHaveBeenCalled()
      expect(deps.settleRenewal).not.toHaveBeenCalled()
    }
  })

  it("confere todas as tentativas da renovação, não só a última", async () => {
    const { deps, markPaid } = makeSetup({
      listRenewals: mock(async () => [
        renewal({ id: "ren-0", createdAt: new Date("2026-05-31T12:00:00Z") }),
        renewal({ status: "failed" }),
      ]),
    })

    await markPaid("renewal:ren-0")

    const [owners] = deps.listProviderAttempts.mock.calls[0] as unknown as [Array<{ ownerId: string }>]
    expect(owners.map((owner) => owner.ownerId)).toEqual(["ren-0", "ren-1"])
    expect((deps.settleRenewal.mock.calls[0] as unknown as [{ ownerId: string }])[0].ownerId).toBe("ren-1")
  })

  it("não consulta o provedor por cartão já recusado e consulta cartão como cartão", async () => {
    const refusedCard = makeSetup({ listProviderAttempts: mock(async () => [attempt({ status: "FAILED" })]) })
    const openCard = makeSetup({
      listProviderAttempts: mock(async () => [attempt({ paymentInstructions: { method: "CARD" } })]),
    })

    expect((await refusedCard.markPaid("renewal:ren-1")).isValid).toBe(true)
    await openCard.markPaid("renewal:ren-1")

    expect(refusedCard.deps.queryProviderStatus).not.toHaveBeenCalled()
    expect(openCard.deps.queryProviderStatus).toHaveBeenCalledWith(expect.objectContaining({ method: "CARD" }))
  })

  it("recusa renovação já paga, de outro cliente ou concluída por outra baixa ao mesmo tempo", async () => {
    const paid = makeSetup({ listRenewals: mock(async () => [renewal({ status: "completed" })]) })
    const race = makeSetup({ recordExternalPayment: mock(async () => null) })

    expect((await paid.markPaid("renewal:ren-1")).errorMessages).toEqual(["Esta fatura já foi paga ou aplicada"])
    expect((await paid.markPaid("renewal:de-outro")).errorMessages).toEqual(["Fatura não encontrada"])
    expect((await race.markPaid("renewal:ren-1")).errorMessages).toEqual(["Esta fatura já foi paga ou aplicada"])
    expect(race.deps.settleRenewal).not.toHaveBeenCalled()
  })
})

describe("baixa externa de parcela da adesão", () => {
  const entry = (over = {}) => ({
    index: 1,
    amount: 30,
    paymentSource: "PROVIDER",
    status: "pending",
    provider: null,
    externalId: null,
    paidAt: null,
    ...over,
  })
  const withLedger = (ledger: unknown[], payments: unknown[] = []) => ({
    listAdhesions: mock(async () => [{ id: "adh-1", installmentLedger: ledger, payments }]),
  })

  it("quita só a parcela escolhida e encerra os pagamentos em aberto da adesão", async () => {
    const { deps, markPaid } = makeSetup(
      withLedger([entry({ index: 0, status: "paid" }), entry()], [{ id: "p-1", status: "pending" }])
    )

    const output = await markPaid("adhesion-ledger:adh-1:1")

    expect(output.isValid).toBe(true)
    expect(deps.settleInstallment).toHaveBeenCalledWith(expect.objectContaining({ adhesionId: "adh-1", ledgerIndex: 1 }) as never)
    expect(deps.supersedePendingAdhesionPayments).toHaveBeenCalledWith("adh-1" as never)
  })

  it("recusa parcela paga e entrega a que já tem cobrança a quem sabe cancelá-la", async () => {
    const paid = makeSetup(withLedger([entry({ status: "paid" })]))
    const charged = makeSetup(withLedger([entry({ externalId: "ch-7" })]))

    expect((await paid.markPaid("adhesion-ledger:adh-1:1")).errorMessages).toEqual(["Esta fatura já foi paga ou aplicada"])
    await charged.markPaid("adhesion-ledger:adh-1:1")
    expect((charged.deps.markRemote.mock.calls[0] as unknown[])[1]).toBe("ch-7")
    expect(charged.deps.settleInstallment).not.toHaveBeenCalled()
  })
})

describe("baixa externa de compra e de cobrança remota", () => {
  const withPurchase = (over = {}) => ({
    listPurchases: mock(async () => [
      { id: "pur-1", profileId: "master-1", teamId: "team-1", legacyChargeId: null, ...over },
    ]),
  })

  it("aplica a compra sem cobrança remota e avisa a venda", async () => {
    const { deps, markPaid } = makeSetup(withPurchase())

    expect((await markPaid("purchase:pur-1")).isValid).toBe(true)
    expect(deps.applyPurchase).toHaveBeenCalledWith(
      expect.objectContaining({ purchaseId: "pur-1", asaasPaymentId: null }) as never
    )
    expect(deps.notifySale).toHaveBeenCalledTimes(1)
  })

  it("leva o comprovante enviado também às cobranças do fluxo antigo", async () => {
    const { deps, markPaid } = makeSetup()

    await markPaid("pay_123", { proofFileNames: ["comprovante-1.pdf"] })

    const [, invoiceId, input] = deps.markRemote.mock.calls[0] as unknown as [string, string, Record<string, unknown>]
    expect(invoiceId).toBe("pay_123")
    expect(input.proofUrl).toContain("/payment-proofs/comprovante-1.pdf")
    expect(input).not.toHaveProperty("proofFileNames")
  })
})

describe("comprovante", () => {
  it("grava até cinco, na ordem, e recusa o sexto sem dar baixa", async () => {
    const names = [1, 2, 3, 4, 5, 6].map((n) => `comprovante-${n}.pdf`)
    const five = makeSetup()
    const six = makeSetup()

    expect((await five.markPaid("renewal:ren-1", { proofFileNames: names.slice(0, 5) })).isValid).toBe(true)
    const [, record] = five.deps.recordExternalPayment.mock.calls[0] as unknown as [string, ExternalPaymentRecord]
    expect(listProofUrls(record).map((url) => url.split("/").at(-1))).toEqual(names.slice(0, 5))
    expect(listProofUrls(readExternalPaymentRecord(JSON.parse(JSON.stringify(record)))!)).toHaveLength(5)

    expect((await six.markPaid("renewal:ren-1", { proofFileNames: names })).errorMessages).toEqual([
      "Anexe no máximo 5 comprovantes",
    ])
    expect(six.deps.settleRenewal).not.toHaveBeenCalled()
  })

  it("não dá baixa apontando para arquivo que não foi recebido ou de outra pasta", async () => {
    const missing = makeSetup({ createDownloadUrl: mock(async () => null) })
    const outside = makeSetup()

    expect((await missing.markPaid("renewal:ren-1", { proofFileNames: ["comprovante-9.pdf"] })).isValid).toBe(false)
    expect((await outside.markPaid("renewal:ren-1", { proofFileNames: ["../m-2/a.pdf"] })).isValid).toBe(false)
    expect(missing.deps.settleRenewal).not.toHaveBeenCalled()
    expect(outside.deps.settleRenewal).not.toHaveBeenCalled()
  })

  it("no envio, recusa arquivo vazio, grande demais ou de outro tipo antes de guardar", async () => {
    const { deps, useCase } = makeSetup()
    const files = [pdf(0), pdf(4 * 1024 * 1024 + 1), new File(["x"], "a.svg", { type: "image/svg+xml" })]

    for (const file of files) expect((await useCase.uploadProof("master-1", file)).isValid).toBe(false)
    expect((await useCase.uploadProof("../master-2", pdf())).isValid).toBe(false)
    expect(deps.upload).not.toHaveBeenCalled()
    expect((await useCase.uploadProof("master-1", pdf())).result).toEqual({ fileName: "comprovante-1.pdf" })
  })

  it("repassa a falha do armazenamento", async () => {
    const { useCase } = makeSetup({ upload: mock(async () => ({ success: false, error: "Falha no envio" })) })
    expect((await useCase.uploadProof("master-1", pdf())).errorMessages).toEqual(["Falha no envio"])
  })

  it("só gera link para nome de arquivo simples, sem sair da pasta do cliente", async () => {
    const { deps, useCase } = makeSetup()

    for (const name of ["../master-2/comprovante-1.pdf", "a/b.pdf", "comprovante-1.pdf.exe", ""]) {
      expect((await useCase.getProofUrl("master-1", name)).isValid).toBe(false)
    }
    expect(deps.createDownloadUrl).not.toHaveBeenCalled()
    expect((await useCase.getProofUrl("master-1", "comprovante-1.pdf")).result).toEqual({
      url: "https://storage.example.com/signed",
    })
  })
})
