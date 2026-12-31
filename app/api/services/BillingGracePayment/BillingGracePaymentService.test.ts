import { afterEach, beforeEach, describe, expect, it, mock, setSystemTime } from "bun:test"
import type { RenewalAccount } from "@/app/api/shared/billing/renewalQuote"
import type { SelfCheckoutCycleOption } from "@/lib/self-checkout/contracts"

/** Carimbo do aceite que a rota envia; o serviço só repassa ao registro. */
const TERMS = { termsAcceptedAt: "2026-11-23T12:00:00.000Z", termsVersion: "2026-08-27" }

const CYCLE_OPTIONS: SelfCheckoutCycleOption[] = [
  { cycle: "monthly", label: "Mensal", months: 1, pixTotal: 59.9, monthlyEquivalent: 59.9, extraUserMonthlyPrice: 19.9, extraTeamMonthlyPrice: 29.9 },
  { cycle: "quarterly", label: "Trimestral", months: 3, pixTotal: 159.9, monthlyEquivalent: 53.3, extraUserMonthlyPrice: 19.9, extraTeamMonthlyPrice: 29.9 },
  { cycle: "annual", label: "Anual", months: 12, pixTotal: 599, monthlyEquivalent: 49.92, extraUserMonthlyPrice: 19.9, extraTeamMonthlyPrice: 29.9 },
]

type Account = {
  accountId: string
  teamId: string | null
  subscriptionId: string | null
  name: string
  email: string
  taxId: string
  cellphone: string
  hasUnlimitedUsers: boolean
  hasPermanentSubscription: boolean
} & RenewalAccount

const accountA: Account = {
  accountId: "account-a",
  teamId: "team-a",
  subscriptionId: "sub-a",
  name: "Conta A",
  email: "a@example.com",
  taxId: "12345678909",
  cellphone: "11999999999",
  hasUnlimitedUsers: false,
  hasPermanentSubscription: false,
  hasManualUnlimitedUsers: false,
  currentCycle: "monthly",
  currentDueDate: new Date("2026-11-01T03:00:00.000Z"),
  teams: [{ id: "team-a", name: "Time A" }],
  extraUsers: [
    { id: "u-ana", name: "Ana", email: "ana@example.com", role: "operator" },
    { id: "u-bia", name: "Bia", email: "bia@example.com", role: "manager" },
  ],
}
const accountB: Account = { ...accountA, accountId: "account-b", teamId: "team-b", subscriptionId: "sub-b", email: "b@example.com" }

const findAccountContext = mock(async (_supabaseId: string): Promise<Account | null> => accountA)
const findByIdempotencyKey = mock(async (_input: { accountId: string; idempotencyKey: string }): Promise<unknown> => null)
const create = mock(async (input: { accountId: string }) => ({ id: `payment-of-${input.accountId}` }))
const attachProviderAttempt = mock(async (input: { id: string }) => ({ id: input.id, attached: true }))
mock.module("@/app/api/infra/data/repositories/billingGracePayment/BillingGracePaymentRepository", () => ({
  billingGracePaymentRepository: {
    findAccountContext, findByIdempotencyKey, create, attachProviderAttempt,
    markFailed: mock(async () => null), markConfirmed: mock(async () => null), completeAndRestoreAccess: mock(async () => null),
  },
}))
mock.module("@/lib/payment-methods/availability", () => ({
  readCardCheckoutProvider: mock(async () => ({ provider: "ABACATE_PAY", publicKey: "pk_dev_12345678" })),
  assertBillingTypeAllowed: mock(async () => undefined),
  resolveCardAvailability: mock(async () => ({ card: true, reason: "AVAILABLE", availableBillingTypes: ["PIX", "CREDIT_CARD"] })),
}))

const createSession = mock(async (_input: { idempotencyKey: string }) => ({ id: "session-1" }))
const createAttempt = mock(async (_input: { idempotencyKey: string }) => ({ id: "attempt-1" }))
mock.module("@/app/api/infra/data/repositories/paymentProviderSession/PaymentProviderSessionRepository", () => ({
  paymentProviderSessionRepository: {
    createSession,
    createAttempt,
    acquireAttemptLease: mock(async () => ({ id: "attempt-1", lease: "lease-1" })),
    updateAttemptWithLease: mock(async () => ({ id: "attempt-1", externalId: "ext-1", paymentInstructions: null })),
  },
}))

let configuredEnvironment: "DEV" | "PRODUCTION" = "DEV"
const select = mock(async (input: { environment: string }) => ({
  provider: "ABACATE_PAY",
  environment: input.environment,
  externalAccountContext: "ctx",
}))
const createPaymentProviderRouter = mock((_environment: string) => ({ select }))
const createPixPayment = mock(async (_input: unknown) => ({ status: "PENDING", externalId: "ext-1", pix: { brCode: "000201" } }))
const createCardPayment = mock(async (_input: unknown) => ({ status: "PENDING", externalId: "card-ext-1", method: "CARD", amountInCents: 10000, currency: "BRL" }))
mock.module("@/app/api/useCases/paymentProviderPayment/paymentProviderPaymentComposition", () => ({
  resolvePaymentProviderEnvironment: () => configuredEnvironment,
  createPaymentProviderRouter,
  createAbacatePayProvider: () => ({ createPixPayment, createCardPayment }),
}))

const { BillingGracePaymentService } = await import("./BillingGracePaymentService")
const newService = () => new BillingGracePaymentService(async () => CYCLE_OPTIONS)

beforeEach(() => {
  for (const fn of [findAccountContext, findByIdempotencyKey, create, attachProviderAttempt, createSession, createAttempt, select, createPaymentProviderRouter, createPixPayment, createCardPayment]) fn.mockClear()
  configuredEnvironment = "DEV"
  findAccountContext.mockResolvedValue(accountA)
  findByIdempotencyKey.mockResolvedValue(null)
  select.mockImplementation(async (input) => ({
    provider: "ABACATE_PAY",
    environment: input.environment,
    externalAccountContext: "ctx",
  }))
})

describe("BillingGracePaymentService — referência da assinatura", () => {
  it("grava na renovação o id da linha de corretor_studio_profile_subscriptions da conta", async () => {
    const subscriptionRowId = "53231c17-e006-4f60-b962-42f34bd33ebc"
    findAccountContext.mockResolvedValue({ ...accountA, subscriptionId: subscriptionRowId })

    await newService().createPixPayment({ ...TERMS, supabaseId: "sb-a", idempotencyKey: "k-sub-ref", cycle: "monthly" })

    expect(create).toHaveBeenCalledWith(expect.objectContaining({ subscriptionId: subscriptionRowId }))
  })
})

describe("BillingGracePaymentService — aceite dos termos", () => {
  it("grava o carimbo do aceite no registro da renovação PIX e cartão", async () => {
    await newService().createPixPayment({ ...TERMS, supabaseId: "sb-a", idempotencyKey: "k-terms-pix", cycle: "monthly" })

    expect(create).toHaveBeenCalledWith(expect.objectContaining(TERMS))
  })
})

describe("BillingGracePaymentService.createPixPayment — ambiente e provider", () => {
  it("seleciona o provider no ambiente configurado na composition, exigindo PIX", async () => {
    configuredEnvironment = "PRODUCTION"

    await newService().createPixPayment({ ...TERMS, supabaseId: "sb-a", idempotencyKey: "k-1", cycle: "monthly" })

    expect(createPaymentProviderRouter).toHaveBeenCalledWith("PRODUCTION")
    expect(select).toHaveBeenCalledWith({ environment: "PRODUCTION", requiredCapabilities: ["ONE_TIME_PAYMENT", "PIX"] })
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ providerEnvironment: "PRODUCTION" }))
    expect(createSession).toHaveBeenCalledWith(expect.objectContaining({ environment: "PRODUCTION" }))
  })

  it("não cria a linha de regularização quando nenhum provider está disponível", async () => {
    select.mockRejectedValue(new Error("Nenhum provider disponível"))

    await expect(newService().createPixPayment({ ...TERMS, supabaseId: "sb-a", idempotencyKey: "k-1", cycle: "monthly" })).rejects.toThrow("Nenhum provider disponível")

    expect(create).not.toHaveBeenCalled()
    expect(createSession).not.toHaveBeenCalled()
    expect(createPixPayment).not.toHaveBeenCalled()
  })

  it("não consulta o provider quando a chave já tem pagamento da própria conta", async () => {
    findByIdempotencyKey.mockResolvedValue({ id: "payment-existing" })

    await newService().createPixPayment({ ...TERMS, supabaseId: "sb-a", idempotencyKey: "k-1", cycle: "monthly" })

    expect(select).not.toHaveBeenCalled()
  })
})

describe("BillingGracePaymentService.createPixPayment — escopo da chave de idempotência", () => {
  it("resolve a conta antes de qualquer consulta pela chave", async () => {
    findAccountContext.mockResolvedValue(null)

    await expect(newService().createPixPayment({ ...TERMS, supabaseId: "sb-x", idempotencyKey: "k-1", cycle: "monthly" })).rejects.toThrow("Somente o master")

    expect(findByIdempotencyKey).not.toHaveBeenCalled()
    expect(create).not.toHaveBeenCalled()
  })

  it("consulta a chave escopada pela conta do chamador", async () => {
    await newService().createPixPayment({ ...TERMS, supabaseId: "sb-a", idempotencyKey: "k-1", cycle: "monthly" })

    expect(findByIdempotencyKey).toHaveBeenCalledWith({ accountId: "account-a", idempotencyKey: "k-1" })
  })

  it("devolve o pagamento existente da própria conta sem criar outro", async () => {
    const existing = { id: "payment-existing", accountId: "account-a" }
    findByIdempotencyKey.mockResolvedValue(existing)

    const result = await newService().createPixPayment({ ...TERMS, supabaseId: "sb-a", idempotencyKey: "k-1", cycle: "monthly" })

    expect(result as unknown).toBe(existing)
    expect(create).not.toHaveBeenCalled()
  })

  it("não devolve o pagamento de outra conta que usou a mesma chave: cria um novo para o chamador", async () => {
    // O pagamento da conta A existe, mas a consulta escopada da conta B não o enxerga.
    findAccountContext.mockResolvedValue(accountB)
    findByIdempotencyKey.mockImplementation(async ({ accountId }) => (accountId === "account-a" ? { id: "payment-of-a" } : null))

    const result = (await newService().createPixPayment({ ...TERMS, supabaseId: "sb-b", idempotencyKey: "shared-key", cycle: "monthly" })) as { id: string }

    expect(result.id).toBe("payment-of-account-b")
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ accountId: "account-b", idempotencyKey: "shared-key", cycle: "monthly" }))
  })

  it("deriva as chaves de sessão e tentativa do provider do id do pagamento, não da chave do cliente", async () => {
    await newService().createPixPayment({ ...TERMS, supabaseId: "sb-a", idempotencyKey: "shared-key", cycle: "monthly" })
    findAccountContext.mockResolvedValue(accountB)
    await newService().createPixPayment({ ...TERMS, supabaseId: "sb-b", idempotencyKey: "shared-key", cycle: "monthly" })

    const sessionKeys = createSession.mock.calls.map(([input]) => input.idempotencyKey)
    const attemptKeys = createAttempt.mock.calls.map(([input]) => input.idempotencyKey)
    expect(sessionKeys).toEqual(["billing-grace-payment:payment-of-account-a", "billing-grace-payment:payment-of-account-b"])
    expect(attemptKeys).toEqual(sessionKeys)
    expect(new Set(attemptKeys).size).toBe(2)
  })
})

describe("BillingGracePaymentService — prazo escolhido", () => {
  afterEach(() => {
    setSystemTime()
  })

  it("cobra a renovação no cartão pelo valor de cartão e associa a tentativa", async () => {
    const service = new BillingGracePaymentService(async () => CYCLE_OPTIONS.map((option) => ({
      ...option,
      creditCardTotal: option.pixTotal + 2,
      maxInstallments: 3,
    })))
    await service.createCardPayment({
      ...TERMS, supabaseId: "sb-a", idempotencyKey: "card-key", cycle: "monthly", cardToken: "ctok_ephemeral", installments: 1,
    })
    expect(select).toHaveBeenCalledWith(expect.objectContaining({ requiredCapabilities: ["ONE_TIME_PAYMENT", "CARD"] }))
    expect(createCardPayment).toHaveBeenCalledWith(expect.objectContaining({ amountInCents: 10170, token: "ctok_ephemeral", installments: 1 }))
    expect(attachProviderAttempt).toHaveBeenCalledWith(expect.objectContaining({ paymentInstructions: { method: "CARD" } }))
  })

  it("cobra o prazo escolhido com os adicionais nominais e grava o ciclo", async () => {
    await newService().createPixPayment({ ...TERMS, supabaseId: "sb-a", idempotencyKey: "k-2", cycle: "quarterly" })

    // Trimestral 159,90 + 2 usuários adicionais (Ana e a manager Bia) 2 x 19,90 x 3 meses = 119,40; o único time é o incluído.
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ cycle: "quarterly", amountCents: 27930, revokedProfileIds: [] }))
    expect(createPixPayment).toHaveBeenCalledWith(expect.objectContaining({ amountInCents: 27930 }))
  })

  it("usa os dados editados do pagador apenas na cobrança", async () => {
    const payer = {
      name: "Pagador atualizado",
      email: "cobranca@example.com",
      taxId: "11222333000181",
      cellphone: "11988887777",
    }

    await newService().createPixPayment({
      ...TERMS,
      supabaseId: "sb-a",
      idempotencyKey: "payer-override",
      cycle: "monthly",
      payer,
    })

    expect(createPixPayment).toHaveBeenCalledWith(expect.objectContaining({ customer: payer }))
    expect(create).toHaveBeenCalledWith(expect.not.objectContaining({ payer }))
  })

  it("cobra só os usuários mantidos e grava quem será revogado", async () => {
    await newService().createPixPayment({ ...TERMS, supabaseId: "sb-a", idempotencyKey: "k-4", cycle: "monthly", keptUserIds: ["u-bia"] })

    expect(create).toHaveBeenCalledWith(expect.objectContaining({ amountCents: 7980, revokedProfileIds: ["u-ana"] }))
  })

  it("recusa manter um usuário que não é da conta", async () => {
    await expect(newService().createPixPayment({ ...TERMS, supabaseId: "sb-a", idempotencyKey: "k-5", cycle: "monthly", keptUserIds: ["u-outra-conta"] }))
      .rejects.toThrow("A lista de usuários mudou")

    expect(create).not.toHaveBeenCalled()
  })

  it("recusa prazo fora da tabela vigente sem criar a cobrança", async () => {
    await expect(newService().createPixPayment({ ...TERMS, supabaseId: "sb-a", idempotencyKey: "k-3", cycle: "member_pro_100" }))
      .rejects.toThrow("Este prazo não está disponível")

    expect(create).not.toHaveBeenCalled()
  })

  it("a cotação lista cada prazo com quem está sendo cobrado", async () => {
    setSystemTime(new Date("2026-11-07T12:00:00.000Z"))
    const quote = await newService().getQuote("sb-a")

    expect(quote.cycles.map((cycle) => cycle.cycle)).toEqual(["monthly", "quarterly", "annual"])
    expect(quote.cycles[0].billedUsers.map((user) => user.id)).toEqual(["u-ana", "u-bia"])
    expect(quote.cycles[0].periodStart).toBe("2026-11-01T03:00:00.000Z")
  })

  it("com atraso maior que o prazo, a cotação mostra o período a partir de hoje", async () => {
    setSystemTime(new Date("2026-12-28T12:00:00.000Z"))

    const quote = await newService().getQuote("sb-a")

    expect(quote.cycles[0].periodStart).toBe("2026-12-28T12:00:00.000Z")
    expect(quote.cycles[0].periodEnd).toBe("2027-01-28T12:00:00.000Z")
    expect(quote.cycles[1].periodStart).toBe("2026-11-01T03:00:00.000Z")
  })

  it("devolve o ciclo anterior no vocabulário do checkout para conta legada", async () => {
    findAccountContext.mockResolvedValueOnce({ ...accountA, currentCycle: "YEARLY" })

    const quote = await newService().getQuote("sb-a")

    expect(quote.currentCycle).toBe("annual")
  })

  it("permite desativar time existente para reduzir custo e adicionar múltiplos novos times", async () => {
    findAccountContext.mockResolvedValueOnce({
      ...accountA,
      teams: [{ id: "team-a", name: "Time A" }, { id: "team-b", name: "Time B" }],
    })

    await newService().createPixPayment({
      ...TERMS,
      supabaseId: "sb-a",
      idempotencyKey: "k-teams-1",
      cycle: "monthly",
      keptUserIds: [],
      keptTeamIds: ["team-a"],
      addedTeamNames: ["Time Novo 1", "Time Novo 2"],
    })

    // 59,90 (plano) + 2 * 29,90 (2 novos times além do incluído) = 119,70 -> 11970 centavos
    expect(create).toHaveBeenCalledWith(expect.objectContaining({
      amountCents: 11970,
      revokedTeamIds: ["team-b"],
      addedTeamNames: ["Time Novo 1", "Time Novo 2"],
    }))
  })

  it("recusa renovação sem nenhum time ativo restante ou com nome de novo time vazio", async () => {
    await expect(newService().createPixPayment({
      ...TERMS,
      supabaseId: "sb-a",
      idempotencyKey: "k-teams-empty",
      cycle: "monthly",
      keptTeamIds: [],
    })).rejects.toThrow("Pelo menos 1 time precisa continuar ativo")

    await expect(newService().createPixPayment({
      ...TERMS,
      supabaseId: "sb-a",
      idempotencyKey: "k-teams-blank",
      cycle: "monthly",
      addedTeamNames: ["   "],
    })).rejects.toThrow("Informe o nome de todos os novos times")

    expect(create).not.toHaveBeenCalled()
  })

  it("permite adicionar novos usuários em plano não anual e rejeita e-mail duplicado", async () => {
    await newService().createPixPayment({
      ...TERMS,
      supabaseId: "sb-a",
      idempotencyKey: "k-users-add",
      cycle: "monthly",
      keptUserIds: ["u-ana"],
      addedUsers: [{ name: "Carlos Novo", email: "carlos@example.com", role: "operator" }],
    })

    // 59,90 (plano) + 2 * 19,90 (u-ana mantida + Carlos Novo) = 99,70 -> 9970 centavos
    expect(create).toHaveBeenCalledWith(expect.objectContaining({
      amountCents: 9970,
      revokedProfileIds: ["u-bia"],
      addedUsers: [{ name: "Carlos Novo", email: "carlos@example.com", role: "operator" }],
    }))

    await expect(newService().createPixPayment({
      ...TERMS,
      supabaseId: "sb-a",
      idempotencyKey: "k-users-dup",
      cycle: "monthly",
      addedUsers: [{ name: "Duplicado", email: "ana@example.com", role: "operator" }],
    })).rejects.toThrow("já está na conta ou duplicado")
  })

  it("cobra R$ 69,90 no PIX e mantém o preço original no cartão quando hasMonthlyPixOffer está ativo", async () => {
    findAccountContext.mockResolvedValue({ ...accountA, hasMonthlyPixOffer: true })
    const service = new BillingGracePaymentService(async () => [
      {
        cycle: "monthly",
        label: "Mensal",
        months: 1,
        pixTotal: 99.9,
        monthlyEquivalent: 99.9,
        creditCardTotal: 109.9,
        maxInstallments: 1,
        extraUserMonthlyPrice: 19.9,
        extraTeamMonthlyPrice: 29.9,
      },
    ])

    await service.createPixPayment({
      ...TERMS,
      supabaseId: "sb-a",
      idempotencyKey: "k-monthly-pix-offer",
      cycle: "monthly",
      keptUserIds: ["u-ana"],
    })
    // 69,90 (plano) + 19,90 (u-ana) = 89,80 -> 8980 centavos
    expect(create).toHaveBeenCalledWith(expect.objectContaining({
      amountCents: 8980,
      cycle: "monthly",
    }))

    create.mockClear()
    await service.createCardPayment({
      ...TERMS,
      supabaseId: "sb-a",
      idempotencyKey: "k-monthly-card-original",
      cycle: "monthly",
      keptUserIds: ["u-ana"],
      cardToken: "ctok_123",
      installments: 1,
    })
    // Cartão mantém o valor original do catálogo (109,90 + 19,90 = 129,80 -> 12980 centavos)
    expect(create).toHaveBeenCalledWith(expect.objectContaining({
      amountCents: 12980,
      cycle: "monthly",
    }))
  })

  it("não cobra nem expõe usuários de suporte e mantém anual ilimitado", async () => {
    findAccountContext.mockResolvedValue({
      ...accountA,
      extraUsers: [
        { id: "u-ana", name: "Ana", email: "ana@example.com", role: "operator" },
        { id: "u-clara", name: "Clara", email: "clara@example.com", role: "backoffice" },
        { id: "u-bo", name: "Joao", email: "joao@corretorstudio.com.br", role: "manager", hasBackofficeUser: true },
        { id: "u-matheus", name: "Matheus", email: "matheuswillock@gmail.com", role: "operator" },
        { id: "u-bruno", name: "Bruno", email: "bruno@onsidemarketing.com.br", role: "manager" },
        { id: "u-debora", name: "Debora", email: "dtaytson@gmail.com", role: "operator" },
        { id: "u-bruna", name: "Bruna", email: "bgeovanaa234@gmail.com", role: "operator" },
        { id: "u-thuane", name: "Thuane", email: "thuane@onsidemarketing.com.br", role: "operator" },
        { id: "u-marketing", name: "Marketing", email: "marketing@onsidemarketing.com.br", role: "operator" },
        { id: "u-eduarda", name: "Eduarda", email: "dudagora@gmail.com", role: "operator" },
      ],
    })

    const quote = await newService().getQuote("sb-a")
    const monthlyQuote = quote.cycles.find((cycle) => cycle.cycle === "monthly")
    const annualQuote = quote.cycles.find((cycle) => cycle.cycle === "annual")

    expect(monthlyQuote?.accountUsers.map((user) => user.email)).toEqual(["ana@example.com", "clara@example.com"])
    expect(monthlyQuote?.billedUsers.map((user) => user.email)).toEqual(["ana@example.com", "clara@example.com"])
    expect(monthlyQuote?.extraUsersTotal).toBe(39.8)
    expect(annualQuote?.unlimitedUsers).toBe(true)
    expect(annualQuote?.billedUsers).toEqual([])
    expect(annualQuote?.extraUsersTotal).toBe(0)

    await newService().createPixPayment({
      ...TERMS,
      supabaseId: "sb-a",
      idempotencyKey: "k-no-support",
      cycle: "monthly",
      keptUserIds: ["u-ana"],
    })

    expect(create).toHaveBeenCalledWith(expect.objectContaining({
      revokedProfileIds: ["u-clara"],
      amountCents: 7980,
    }))
  })
})
