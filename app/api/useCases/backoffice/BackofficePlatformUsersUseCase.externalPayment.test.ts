import { describe, expect, it, mock } from "bun:test"
import { Output } from "@/lib/output"
import {
  executeMarkMasterUserInvoicePaidExternally,
  type ExternalPaymentUseCaseDeps,
} from "./markInvoicePaidExternally"

const actor = {
  profileId: "op-1",
  backofficeUserId: "bo-1",
  backofficeEmail: "ops@corretorstudio.com",
}

function makeDeps(overrides: Partial<ExternalPaymentUseCaseDeps> = {}): ExternalPaymentUseCaseDeps {
  return {
    findMasterById: mock(async () => ({
      id: "master-1",
      email: "master@corretora.com",
      asaasCustomerId: "cus_1",
      asaasCustomerAccount: "primary" as const,
    })),
    findAdhesionsByProfileId: mock(async () => []),
    findPendingActionById: mock(async () => ({
      id: "pa-1",
      masterId: "master-1",
      actionType: "add_user",
      status: "pending",
      paymentId: null,
      asaasAccount: null,
      provider: null,
      providerAttemptId: null,
      payload: { totalCharge: 99 },
    })),
    findPendingActionByPaymentId: mock(async () => null),
    findProviderAttemptById: mock(async () => null),
    queryProviderStatus: mock(async () => ({ status: "PENDING" })),
    cancelAsaasPayment: mock(async () => ({ ok: true as const })),
    clearPendingActionPaymentId: mock(async () => {}),
    findAsaasPaymentAcrossAccounts: mock(async () => null),
    resolveKnownAsaasAccounts: mock((profile) =>
      profile.asaasCustomerId
        ? [{ account: profile.asaasCustomerAccount, customerId: profile.asaasCustomerId }]
        : []
    ),
    guardLegacyInvoiceWrite: mock(() => null),
    applyExternalPayment: mock(async () => new Output(true, ["Aplicada"], [], {})),
    findPlatformPurchase: mock(async () => null),
    applyPlatformPurchaseExternalPayment: mock(async () => new Output(true, ["Aplicada"], [], {})),
    findChangeOrder: mock(async () => null),
    applyChangeOrderExternalPayment: mock(async () => new Output(true, ["Aplicada"], [], {})),
    applyAdhesionInstallmentExternalPayment: mock(async () => ({ ok: true as const })),
    registerAsaasChargeExternalPayment: mock(async () => ({ created: true, renewedUntil: null as Date | null })),
    notifySale: mock(async () => {}),
    now: () => new Date("2026-11-27T16:00:00.000Z"),
    ...overrides,
  }
}

const expectedExternalPayment = {
  reference: "REC-OUTRAS",
  proofUrl: null,
  operatorId: "op-1",
  paidAt: "2026-11-27T16:00:00.000Z",
}

function asaasPayment(overrides: Record<string, unknown> = {}) {
  return mock(async () => ({
    account: "primary" as const,
    payment: { id: "pay_9", status: "PENDING", ...overrides },
  }))
}

const openPurchase = { id: "pur-1", status: "pending", asaasPaymentId: "pay_9" }
const awaitingOrder = {
  id: "ord-1",
  masterProfileId: "master-1",
  status: "awaiting_payment",
  asaasPaymentId: "pay_9",
  asaasAccount: "primary" as const,
}
const adhesionWithLedger = {
  id: "adh-1",
  productName: "CRM",
  installmentLedger: [
    { index: 0, amount: 100, paymentSource: "ASAAS", status: "pending", asaasPaymentId: "pay_9", paidAt: null },
  ],
  paidAt: null,
  createdAt: new Date("2026-10-01T00:00:00.000Z"),
  asaasCustomerId: "cus_1",
  asaasAccount: "primary" as const,
}

describe("baixa externa de cobrança Asaas ligada a compra de plataforma", () => {
  const run = (deps: ExternalPaymentUseCaseDeps) =>
    executeMarkMasterUserInvoicePaidExternally("master-1", "pay_9", { reference: "REC-OUTRAS" }, actor, deps)
  const purchaseDeps = (overrides: Partial<ExternalPaymentUseCaseDeps> = {}) =>
    makeDeps({
      findAsaasPaymentAcrossAccounts: asaasPayment({ externalReference: "platform-purchase-pur-1" }),
      findPlatformPurchase: mock(async () => openPurchase),
      ...overrides,
    })

  it("cancela a cobrança no Asaas e depois grava a baixa na compra", async () => {
    const deps = purchaseDeps()

    const output = await run(deps)

    expect(output.isValid).toBe(true)
    expect(deps.cancelAsaasPayment).toHaveBeenCalledWith("pay_9", "primary")
    expect(deps.applyPlatformPurchaseExternalPayment).toHaveBeenCalledWith({
      purchaseId: "pur-1",
      asaasPaymentId: "pay_9",
      account: "primary",
      externalPayment: expectedExternalPayment,
    })
    expect(deps.applyExternalPayment).not.toHaveBeenCalled()
  })

  it("notifica a venda como o webhook, com provedor EXTERNAL e o resultado da compra", async () => {
    const deps = purchaseDeps({
      applyPlatformPurchaseExternalPayment: mock(
        async () =>
          new Output(true, ["Aplicada"], [], {
            checkoutId: "pur-1",
            productSlug: "email-credits-1k",
            amount: 49.9,
            description: "Créditos de e-mail",
          })
      ),
    })

    await run(deps)

    expect(deps.notifySale).toHaveBeenCalledTimes(1)
    expect(deps.notifySale).toHaveBeenCalledWith({
      saleOrigin: "platform_purchase",
      saleId: "pur-1",
      paymentId: "pay_9",
      buyerName: "Cliente Corretor Studio",
      buyerEmail: "master@corretora.com",
      planName: "Créditos de e-mail",
      amountCents: 4990,
      paymentMethod: "EXTERNAL",
      provider: "EXTERNAL",
      confirmedAt: new Date("2026-11-27T16:00:00.000Z"),
    })
  })

  it("não notifica quando a compra não é aplicada", async () => {
    const deps = purchaseDeps({
      applyPlatformPurchaseExternalPayment: mock(async () => new Output(false, [], ["Falhou"], null)),
    })

    expect((await run(deps)).isValid).toBe(false)
    expect(deps.notifySale).not.toHaveBeenCalled()
  })

  it("recusa compra já paga ou cancelada sem cancelar a cobrança", async () => {
    for (const status of ["paid", "canceled"]) {
      const deps = purchaseDeps({ findPlatformPurchase: mock(async () => ({ ...openPurchase, status })) })

      const output = await run(deps)

      expect(output.isValid).toBe(false)
      expect(deps.cancelAsaasPayment).not.toHaveBeenCalled()
      expect(deps.applyPlatformPurchaseExternalPayment).not.toHaveBeenCalled()
    }
  })

  it("recusa cobrança já paga no Asaas e cobrança removida sem ligação a ação pendente", async () => {
    const paid = purchaseDeps({
      findAsaasPaymentAcrossAccounts: asaasPayment({ status: "RECEIVED", externalReference: "platform-purchase-pur-1" }),
    })
    expect((await run(paid)).errorMessages[0]).toContain("já está paga")

    const removed = makeDeps({ findAsaasPaymentAcrossAccounts: asaasPayment({ deleted: true }) })
    expect((await run(removed)).errorMessages[0]).toContain("removida")
  })

  it("não cancela nem aplica quando a conta é legada sem permissão de escrita ou o cancelamento falha", async () => {
    const legacy = purchaseDeps({
      guardLegacyInvoiceWrite: mock(() => new Output(false, [], ["Fatura da conta legada"], null)),
    })
    expect((await run(legacy)).isValid).toBe(false)
    expect(legacy.cancelAsaasPayment).not.toHaveBeenCalled()

    const cancelFails = purchaseDeps({
      cancelAsaasPayment: mock(async () => ({ ok: false as const, error: "Não foi possível cancelar a cobrança no Asaas" })),
    })
    expect((await run(cancelFails)).errorMessages[0]).toContain("cancelar a cobrança")
    expect(cancelFails.applyPlatformPurchaseExternalPayment).not.toHaveBeenCalled()
  })

  it("permite repetir a baixa quando a cobrança já foi removida no Asaas por tentativa anterior", async () => {
    const deps = purchaseDeps({
      findAsaasPaymentAcrossAccounts: asaasPayment({ deleted: true, externalReference: "platform-purchase-pur-1" }),
    })

    expect((await run(deps)).isValid).toBe(true)
    expect(deps.applyPlatformPurchaseExternalPayment).toHaveBeenCalledTimes(1)
  })
})

describe("baixa externa de cobrança Asaas ligada a ordem de alteração de assinatura", () => {
  const run = (deps: ExternalPaymentUseCaseDeps) =>
    executeMarkMasterUserInvoicePaidExternally("master-1", "pay_9", { reference: "REC-OUTRAS" }, actor, deps)
  const orderDeps = (overrides: Partial<ExternalPaymentUseCaseDeps> = {}) =>
    makeDeps({
      findAsaasPaymentAcrossAccounts: asaasPayment({ externalReference: "subscription-change-order-ord-1" }),
      findChangeOrder: mock(async () => awaitingOrder),
      ...overrides,
    })

  it("cancela a cobrança no Asaas e depois aplica a ordem com a baixa externa", async () => {
    const deps = orderDeps()

    const output = await run(deps)

    expect(output.isValid).toBe(true)
    expect(deps.cancelAsaasPayment).toHaveBeenCalledWith("pay_9", "primary")
    expect(deps.applyChangeOrderExternalPayment).toHaveBeenCalledWith({
      orderId: "ord-1",
      masterProfileId: "master-1",
      asaasPaymentId: "pay_9",
      account: "primary",
      externalPayment: expectedExternalPayment,
    })
  })

  it("notifica a alteração de assinatura com o valor da ordem aplicada", async () => {
    const deps = orderDeps({
      applyChangeOrderExternalPayment: mock(
        async () => new Output(true, ["Aplicada"], [], { targetAmount: 129.9 })
      ),
    })

    await run(deps)

    expect(deps.notifySale).toHaveBeenCalledWith(
      expect.objectContaining({
        saleOrigin: "subscription_change_order",
        saleId: "ord-1",
        paymentId: "pay_9",
        amountCents: 12990,
        provider: "EXTERNAL",
      })
    )
  })

  it("não notifica ordem recusada", async () => {
    const deps = orderDeps({ findChangeOrder: mock(async () => ({ ...awaitingOrder, status: "applied" })) })

    await run(deps)

    expect(deps.notifySale).not.toHaveBeenCalled()
  })

  it("recusa ordem já aplicada, em rascunho, de outro master ou de outra cobrança", async () => {
    for (const order of [
      { ...awaitingOrder, status: "applied" },
      { ...awaitingOrder, status: "draft" },
      { ...awaitingOrder, masterProfileId: "outro-master" },
      { ...awaitingOrder, asaasPaymentId: "pay_outra" },
    ]) {
      const deps = orderDeps({ findChangeOrder: mock(async () => order) })

      const output = await run(deps)

      expect(output.isValid).toBe(false)
      expect(deps.cancelAsaasPayment).not.toHaveBeenCalled()
      expect(deps.applyChangeOrderExternalPayment).not.toHaveBeenCalled()
    }
  })
})

describe("baixa externa de cobrança Asaas ligada a parcela de adesão", () => {
  const run = (deps: ExternalPaymentUseCaseDeps) =>
    executeMarkMasterUserInvoicePaidExternally("master-1", "pay_9", { reference: "REC-OUTRAS" }, actor, deps)
  const adhesionDeps = (overrides: Partial<ExternalPaymentUseCaseDeps> = {}) =>
    makeDeps({
      findAsaasPaymentAcrossAccounts: asaasPayment(),
      findAdhesionsByProfileId: mock(async () => [adhesionWithLedger]),
      ...overrides,
    })

  it("delega a baixa à parcela e entrega a ela o cancelamento da cobrança no Asaas", async () => {
    const deps = adhesionDeps()

    const output = await run(deps)

    expect(output.isValid).toBe(true)
    const call = (deps.applyAdhesionInstallmentExternalPayment as ReturnType<typeof mock>).mock.calls[0][0]
    expect(call).toMatchObject({
      adhesionId: "adh-1",
      asaasPaymentId: "pay_9",
      externalPayment: expectedExternalPayment,
    })
    expect(deps.cancelAsaasPayment).not.toHaveBeenCalled()
    await call.cancelCharge()
    expect(deps.cancelAsaasPayment).toHaveBeenCalledWith("pay_9", "primary")
  })

  it("devolve o erro da parcela (já paga ou cancelamento que falhou) sem sucesso parcial", async () => {
    const deps = adhesionDeps({
      applyAdhesionInstallmentExternalPayment: mock(async () => ({
        ok: false as const,
        error: "Esta fatura já está paga",
      })),
    })

    const output = await run(deps)

    expect(output.isValid).toBe(false)
    expect(output.errorMessages[0]).toBe("Esta fatura já está paga")
  })

  it("bloqueia parcela da conta legada sem permissão de escrita", async () => {
    const deps = adhesionDeps({
      guardLegacyInvoiceWrite: mock(() => new Output(false, [], ["Fatura da conta legada"], null)),
    })

    expect((await run(deps)).isValid).toBe(false)
    expect(deps.applyAdhesionInstallmentExternalPayment).not.toHaveBeenCalled()
  })
})

describe("baixa externa de cobrança Asaas sem registro local", () => {
  const run = (deps: ExternalPaymentUseCaseDeps) =>
    executeMarkMasterUserInvoicePaidExternally("master-1", "pay_9", { reference: "REC-OUTRAS" }, actor, deps)
  const renewalPayment = {
    value: 199.9,
    dueDate: "2026-12-05",
    description: "Assinatura Corretor Studio",
    subscription: "sub_1",
  }
  const unlinkedDeps = (
    payment: Record<string, unknown> = renewalPayment,
    overrides: Partial<ExternalPaymentUseCaseDeps> = {}
  ) => makeDeps({ findAsaasPaymentAcrossAccounts: asaasPayment(payment), ...overrides })

  it("renovação recorrente: grava a baixa renovando a assinatura, entrega o cancelamento da cobrança e notifica a venda", async () => {
    const deps = unlinkedDeps(renewalPayment, {
      registerAsaasChargeExternalPayment: mock(async () => ({
        created: true,
        renewedUntil: new Date("2027-01-05T00:00:00.000Z"),
      })),
    })

    const output = await run(deps)

    expect(output.isValid).toBe(true)
    expect(deps.registerAsaasChargeExternalPayment).toHaveBeenCalledWith({
      cancelCharge: expect.any(Function),
      profileId: "master-1",
      asaasPaymentId: "pay_9",
      asaasAccount: "primary",
      asaasSubscriptionId: "sub_1",
      amount: 199.9,
      dueDate: new Date("2026-12-05"),
      description: "Assinatura Corretor Studio",
      reference: "REC-OUTRAS",
      proofUrl: null,
      additionalProofUrls: [],
      operatorId: "op-1",
      paidAt: new Date("2026-11-27T16:00:00.000Z"),
      renewSubscription: true,
      now: new Date("2026-11-27T16:00:00.000Z"),
    })
    expect(output.result).toMatchObject({ origin: "asaas_unlinked", renewedUntil: "2027-01-05T00:00:00.000Z" })
    expect(deps.cancelAsaasPayment).not.toHaveBeenCalled()
    const { cancelCharge } = (deps.registerAsaasChargeExternalPayment as ReturnType<typeof mock>).mock.calls[0][0]
    await cancelCharge()
    expect(deps.cancelAsaasPayment).toHaveBeenCalledWith("pay_9", "primary")
    expect(deps.notifySale).toHaveBeenCalledWith(
      expect.objectContaining({
        saleOrigin: "subscription_renewal",
        paymentId: "pay_9",
        amountCents: 19990,
        provider: "EXTERNAL",
      })
    )
    expect(deps.applyExternalPayment).not.toHaveBeenCalled()
  })

  it("cobrança sem assinatura: grava a baixa sem renovar e notifica como cobrança avulsa", async () => {
    const deps = unlinkedDeps({ value: 80, dueDate: "2026-12-05" })

    const output = await run(deps)

    expect(output.isValid).toBe(true)
    expect(deps.registerAsaasChargeExternalPayment).toHaveBeenCalledWith(
      expect.objectContaining({ renewSubscription: false, asaasSubscriptionId: null, amount: 80 })
    )
    expect(deps.notifySale).toHaveBeenCalledWith(
      expect.objectContaining({ saleOrigin: "standalone_charge", amountCents: 8000 })
    )
  })

  it("recusa cobrança já paga ou fora de pendente/vencida sem cancelar nem gravar", async () => {
    for (const status of ["RECEIVED", "CONFIRMED", "REFUNDED", "CANCELED"]) {
      const deps = unlinkedDeps({ ...renewalPayment, status })

      expect((await run(deps)).isValid).toBe(false)
      expect(deps.cancelAsaasPayment).not.toHaveBeenCalled()
      expect(deps.registerAsaasChargeExternalPayment).not.toHaveBeenCalled()
      expect(deps.notifySale).not.toHaveBeenCalled()
    }
  })

  it("aceita cobrança vencida", async () => {
    const deps = unlinkedDeps({ ...renewalPayment, status: "OVERDUE" })

    expect((await run(deps)).isValid).toBe(true)
  })

  it("é idempotente: baixa já registrada é recusada sem notificar de novo", async () => {
    const deps = unlinkedDeps(renewalPayment, {
      registerAsaasChargeExternalPayment: mock(async () => ({ created: false, renewedUntil: null })),
    })

    const output = await run(deps)

    expect(output.isValid).toBe(false)
    expect(output.errorMessages[0]).toContain("já foi paga")
    expect(deps.notifySale).not.toHaveBeenCalled()
  })

  it("recusa cobrança removida no Asaas: sem vínculo local não há como saber se foi baixa interrompida", async () => {
    const deps = unlinkedDeps({ ...renewalPayment, deleted: true })

    expect((await run(deps)).errorMessages[0]).toContain("removida")
    expect(deps.registerAsaasChargeExternalPayment).not.toHaveBeenCalled()
  })

  it("devolve o erro do cancelamento no Asaas sem notificar (a baixa é desfeita no repositório)", async () => {
    const deps = unlinkedDeps(renewalPayment, {
      registerAsaasChargeExternalPayment: mock(async () => ({
        created: false,
        renewedUntil: null,
        cancelError: "Não foi possível cancelar a cobrança no Asaas",
      })),
    })

    const output = await run(deps)

    expect(output.isValid).toBe(false)
    expect(output.errorMessages[0]).toContain("cancelar a cobrança")
    expect(deps.notifySale).not.toHaveBeenCalled()
  })

  it("não grava nem notifica quando a conta é legada sem permissão de escrita", async () => {
    const legacy = unlinkedDeps(renewalPayment, {
      guardLegacyInvoiceWrite: mock(() => new Output(false, [], ["Fatura da conta legada"], null)),
    })

    expect((await run(legacy)).isValid).toBe(false)
    expect(legacy.registerAsaasChargeExternalPayment).not.toHaveBeenCalled()
    expect(legacy.notifySale).not.toHaveBeenCalled()
  })

  it("mantém indisponível a baixa de cobranças de fluxos próprios (checkout, cobrança avulsa, operador)", async () => {
    for (const externalReference of ["billing-intent:profile-1", "backoffice-payment-abc", "pending-operator-1"]) {
      const deps = unlinkedDeps({ ...renewalPayment, externalReference })

      const output = await run(deps)

      expect(output.errorMessages[0]).toContain("Baixa externa indisponível")
      expect(deps.cancelAsaasPayment).not.toHaveBeenCalled()
      expect(deps.registerAsaasChargeExternalPayment).not.toHaveBeenCalled()
    }
  })

  it("recusa baixa de fatura já regularizada por baixa externa (linhas locais)", async () => {
    const deps = makeDeps()

    for (const id of ["external-payment:platform-purchase:pur-1", "adhesion-ledger:adh-1:0"]) {
      const output = await executeMarkMasterUserInvoicePaidExternally(
        "master-1",
        id,
        { reference: "REC" },
        actor,
        deps
      )
      expect(output.errorMessages[0]).toContain("já está paga externamente")
    }
  })
})

describe("executeMarkMasterUserInvoicePaidExternally (Fase D)", () => {
  it("aplica pending_action sem provedor gravando externalPayment", async () => {
    const deps = makeDeps()
    const output = await executeMarkMasterUserInvoicePaidExternally(
      "master-1",
      "pending-action-pa-1",
      { reference: "PIX-RECIBO-01", proofUrl: "https://cdn.example.com/comprovante.pdf" },
      actor,
      deps
    )

    expect(output.isValid).toBe(true)
    expect(deps.cancelAsaasPayment).not.toHaveBeenCalled()
    expect(deps.applyExternalPayment).toHaveBeenCalledWith("pa-1", {
      reference: "PIX-RECIBO-01",
      proofUrl: "https://cdn.example.com/comprovante.pdf",
      operatorId: "op-1",
      paidAt: "2026-11-27T16:00:00.000Z",
    })
    expect(deps.notifySale).toHaveBeenCalledWith({
      saleOrigin: "pending_action",
      saleId: "pending-action-pa-1",
      paymentId: "pending-action-pa-1",
      buyerName: "Cliente Corretor Studio",
      buyerEmail: "master@corretora.com",
      planName: "Ação pendente / Upgrade",
      amountCents: 9900,
      paymentMethod: "EXTERNAL",
      provider: "EXTERNAL",
      confirmedAt: new Date("2026-11-27T16:00:00.000Z"),
    })
  })

  it("não notifica quando a ação pendente não é aplicada", async () => {
    const deps = makeDeps({
      applyExternalPayment: mock(async () => new Output(false, [], ["Falhou"], null)),
    })

    const output = await executeMarkMasterUserInvoicePaidExternally(
      "master-1",
      "pending-action-pa-1",
      { reference: "REC-3" },
      actor,
      deps
    )

    expect(output.isValid).toBe(false)
    expect(deps.notifySale).not.toHaveBeenCalled()
  })

  it("para pending_action com provider ABACATE_PAY e tentativa expirada/cancelada, aplica sem chamar Asaas", async () => {
    const deps = makeDeps({
      findPendingActionById: mock(async () => ({
        id: "pa-1",
        masterId: "master-1",
        actionType: "create_team",
        status: "pending",
        paymentId: null,
        asaasAccount: null,
        provider: "ABACATE_PAY",
        providerAttemptId: "att-1",
        payload: { totalCharge: 199 },
      })),
      findProviderAttemptById: mock(async () => ({
        id: "att-1",
        ownerType: "PENDING_ACTION_ADDON",
        ownerId: "pa-1",
        provider: "ABACATE_PAY",
        environment: "PRODUCTION" as const,
        externalAccountContext: "default",
        externalId: "bill_123",
        paymentInstructions: { method: "PIX" },
        status: "PENDING",
      })),
      queryProviderStatus: mock(async () => ({ status: "EXPIRED" })),
    })

    const output = await executeMarkMasterUserInvoicePaidExternally(
      "master-1",
      "pending-action-pa-1",
      { reference: "TED-998" },
      actor,
      deps
    )

    expect(output.isValid).toBe(true)
    expect(deps.queryProviderStatus).toHaveBeenCalledTimes(1)
    expect(deps.cancelAsaasPayment).not.toHaveBeenCalled()
    expect(deps.applyExternalPayment).toHaveBeenCalledTimes(1)
  })

  it("rejeita quando há cobrança ainda PENDING ou falha ao consultar o provedor multi-provider", async () => {
    const openDeps = makeDeps({
      findPendingActionById: mock(async () => ({
        id: "pa-1",
        masterId: "master-1",
        actionType: "create_team",
        status: "pending",
        paymentId: null,
        asaasAccount: null,
        provider: "ABACATE_PAY",
        providerAttemptId: "att-1",
        payload: { totalCharge: 199 },
      })),
      findProviderAttemptById: mock(async () => ({
        id: "att-1",
        ownerType: "PENDING_ACTION_ADDON",
        ownerId: "pa-1",
        provider: "ABACATE_PAY",
        environment: "PRODUCTION" as const,
        externalAccountContext: "default",
        externalId: "bill_123",
        paymentInstructions: { method: "PIX" },
        status: "PENDING",
      })),
      queryProviderStatus: mock(async () => ({ status: "PENDING" })),
    })

    const openOut = await executeMarkMasterUserInvoicePaidExternally(
      "master-1",
      "pending-action-pa-1",
      { reference: "TED-998" },
      actor,
      openDeps
    )
    expect(openOut.isValid).toBe(false)
    expect(openOut.errorMessages[0]).toContain("cobrança aberta no provedor")
    expect(openDeps.applyExternalPayment).not.toHaveBeenCalled()

    const errorDeps = makeDeps({
      findPendingActionById: openDeps.findPendingActionById,
      findProviderAttemptById: openDeps.findProviderAttemptById,
      queryProviderStatus: mock(async () => {
        throw new Error("timeout")
      }),
    })
    const errOut = await executeMarkMasterUserInvoicePaidExternally(
      "master-1",
      "pending-action-pa-1",
      { reference: "TED-998" },
      actor,
      errorDeps
    )
    expect(errOut.isValid).toBe(false)
    expect(errOut.errorMessages[0]).toContain("Não foi possível consultar")
    expect(errorDeps.applyExternalPayment).not.toHaveBeenCalled()
  })

  it("rejeita quando o provedor multi-provider já confirma pagamento (CONFIRMED)", async () => {
    const deps = makeDeps({
      findPendingActionById: mock(async () => ({
        id: "pa-1",
        masterId: "master-1",
        actionType: "create_team",
        status: "pending",
        paymentId: null,
        asaasAccount: null,
        provider: "ABACATE_PAY",
        providerAttemptId: "att-1",
        payload: { totalCharge: 199 },
      })),
      findProviderAttemptById: mock(async () => ({
        id: "att-1",
        ownerType: "PENDING_ACTION_ADDON",
        ownerId: "pa-1",
        provider: "ABACATE_PAY",
        environment: "PRODUCTION" as const,
        externalAccountContext: "default",
        externalId: "bill_123",
        paymentInstructions: { method: "PIX" },
        status: "PENDING",
      })),
      queryProviderStatus: mock(async () => ({ status: "CONFIRMED" })),
    })

    const output = await executeMarkMasterUserInvoicePaidExternally(
      "master-1",
      "pending-action-pa-1",
      { reference: "TED-998" },
      actor,
      deps
    )

    expect(output.isValid).toBe(false)
    expect(output.errorMessages[0]).toContain("já está paga")
    expect(deps.applyExternalPayment).not.toHaveBeenCalled()
  })

  it("cancela cobrança Asaas pendente antes da baixa local", async () => {
    const deps = makeDeps({
      findAsaasPaymentAcrossAccounts: mock(async () => ({
        account: "primary" as const,
        payment: {
          id: "pay_123",
          status: "PENDING",
          externalReference: "pending-action-pa-1",
        },
      })),
      findPendingActionById: mock(async () => ({
        id: "pa-1",
        masterId: "master-1",
        actionType: "add_user",
        status: "pending",
        paymentId: "pay_123",
        asaasAccount: "primary" as const,
        provider: null,
        providerAttemptId: null,
        payload: { totalCharge: 99 },
      })),
    })

    const output = await executeMarkMasterUserInvoicePaidExternally(
      "master-1",
      "pay_123",
      { reference: "DINHEIRO-01" },
      actor,
      deps
    )

    expect(output.isValid).toBe(true)
    expect(deps.cancelAsaasPayment).toHaveBeenCalledWith("pay_123", "primary")
    expect(deps.clearPendingActionPaymentId).toHaveBeenCalledWith("pa-1")
    expect(deps.applyExternalPayment).toHaveBeenCalledTimes(1)
  })

  it("rejeita tentativa em fatura já paga/aplicada", async () => {
    const deps = makeDeps({
      findPendingActionById: mock(async () => ({
        id: "pa-1",
        masterId: "master-1",
        actionType: "add_user",
        status: "applied",
        paymentId: null,
        asaasAccount: null,
        provider: null,
        providerAttemptId: null,
        payload: { paymentStatus: "CONFIRMED" },
      })),
    })

    const output = await executeMarkMasterUserInvoicePaidExternally(
      "master-1",
      "pending-action-pa-1",
      { reference: "REC-2" },
      actor,
      deps
    )

    expect(output.isValid).toBe(false)
    expect(output.errorMessages[0]).toContain("já foi paga")
    expect(deps.applyExternalPayment).not.toHaveBeenCalled()
  })

  it("rejeita referência vazia e URL de comprovante inválida", async () => {
    const deps = makeDeps()

    const noRef = await executeMarkMasterUserInvoicePaidExternally(
      "master-1",
      "pending-action-pa-1",
      { reference: "   " },
      actor,
      deps
    )
    expect(noRef.isValid).toBe(false)

    const badProof = await executeMarkMasterUserInvoicePaidExternally(
      "master-1",
      "pending-action-pa-1",
      { reference: "REC-1", proofUrl: "ftp://example.com/comprovante.pdf" },
      actor,
      deps
    )
    expect(badProof.isValid).toBe(false)
    expect(deps.applyExternalPayment).not.toHaveBeenCalled()
  })
})
