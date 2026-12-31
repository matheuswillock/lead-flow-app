import { describe, expect, it } from "bun:test"
import type { SelfCheckoutCycleOption } from "@/lib/self-checkout/contracts"
import {
  addMonths,
  applyMonthlyPixOffer,
  MONTHLY_PIX_OFFER_PRICE,
  quoteRenewal,
  quoteRenewalCycle,
  resolveActiveTeamAfterRevoke,
  resolveRenewedPeriod,
  resolveRevokedTeamIds,
  resolveRevokedUserIds,
  type RenewalAccount,
} from "./renewalQuote"

const NOW = new Date("2026-11-07T12:00:00.000Z")

const monthly: SelfCheckoutCycleOption = {
  cycle: "monthly",
  label: "Mensal",
  months: 1,
  pixTotal: 59.9,
  monthlyEquivalent: 59.9,
  creditCardTotal: 62.9,
  maxInstallments: 1,
  extraUserMonthlyPrice: 19.9,
  extraTeamMonthlyPrice: 29.9,
}

const annual: SelfCheckoutCycleOption = {
  cycle: "annual",
  label: "Anual",
  months: 12,
  pixTotal: 599,
  monthlyEquivalent: 49.92,
  creditCardTotal: 659,
  maxInstallments: 18,
  extraUserMonthlyPrice: 19.9,
  extraTeamMonthlyPrice: 29.9,
}

function account(overrides: Partial<RenewalAccount> = {}): RenewalAccount {
  return {
    extraUsers: [
      { id: "u-ana", name: "Ana Souza", email: "ana@corretora.com.br", role: "operator" },
      { id: "u-caio", name: "Caio Lima", email: "caio@corretora.com.br", role: "manager" },
    ],
    teams: [
      { id: "t-1", name: "Corretora Exemplo" },
      { id: "t-2", name: "Time Saúde" },
    ],
    hasManualUnlimitedUsers: false,
    currentCycle: "monthly",
    currentDueDate: new Date("2026-11-01T03:00:00.000Z"),
    ...overrides,
  }
}

describe("quoteRenewalCycle", () => {
  it("cobra plano + cada usuário e time adicional pelo nome, com preço único pelo período", () => {
    const quote = quoteRenewalCycle(monthly, account(), NOW)

    expect(quote.billedUsers.map((user) => user.email)).toEqual(["ana@corretora.com.br", "caio@corretora.com.br"])
    expect(quote.billedTeams).toEqual([{ id: "t-2", name: "Time Saúde" }])
    expect(quote.extraUsersTotal).toBe(39.8)
    expect(quote.extraTeamsTotal).toBe(29.9)
    expect(quote.pixTotal).toBe(129.6)
    expect(quote.cardTotal).toBe(132.6)
  })

  it("usuário adicional cobra o valor mensal vezes os meses do prazo", () => {
    const quarterly: SelfCheckoutCycleOption = { ...monthly, cycle: "quarterly", label: "Trimestral", months: 3, pixTotal: 159.9 }
    const quote = quoteRenewalCycle(quarterly, account(), NOW)

    // 2 usuários x R$ 19,90 x 3 meses; o time continua com preço único do período
    expect(quote.extraUsersTotal).toBe(119.4)
    expect(quote.extraTeamsTotal).toBe(29.9)
    expect(quote.pixTotal).toBe(309.2)
  })

  it("o novo período começa no vencimento antigo, não na data do pagamento", () => {
    const quote = quoteRenewalCycle(monthly, account(), NOW)

    expect(quote.periodStart).toBe("2026-11-01T03:00:00.000Z")
    expect(quote.periodEnd).toBe("2026-12-01T03:00:00.000Z")
  })

  it("anual não cobra usuários e limita as parcelas aos meses do prazo", () => {
    const quote = quoteRenewalCycle(annual, account(), NOW)

    expect(quote.unlimitedUsers).toBe(true)
    expect(quote.billedUsers).toEqual([])
    expect(quote.pixTotal).toBe(628.9)
    expect(quote.maxInstallments).toBe(12)
  })

  it("quem é anual e renova num prazo menor é avisado de que perde o ilimitado", () => {
    const quote = quoteRenewalCycle(monthly, account({ currentCycle: "ANNUAL" }), NOW)

    expect(quote.losesUnlimitedUsers).toBe(true)
    expect(quote.billedUsers).toHaveLength(2)
  })

  it("ilimitado concedido pelo time interno continua grátis em qualquer prazo", () => {
    const quote = quoteRenewalCycle(monthly, account({ hasManualUnlimitedUsers: true }), NOW)

    expect(quote.unlimitedUsers).toBe(true)
    expect(quote.extraUsersTotal).toBe(0)
    expect(quote.losesUnlimitedUsers).toBe(false)
  })

  it("sem vencimento registrado, o período começa hoje", () => {
    const quote = quoteRenewalCycle(monthly, account({ currentDueDate: null }), NOW)

    expect(quote.periodStart).toBe(NOW.toISOString())
  })

  it("exclui usuários de suporte (backoffice/corretorstudio e e-mails de suporte) da cobrança e da exibição", () => {
    const ctx = account({
      teams: [{ id: "t-1", name: "Corretora Exemplo" }],
      extraUsers: [
        { id: "u-op-1", name: "Ana Operadora", email: "ana@corretora.com.br", role: "operator" },
        { id: "u-adm-1", name: "Clara Backoffice", email: "clara@corretora.com.br", role: "backoffice" },
        { id: "u-bo-1", name: "Joao", email: "joao@corretorstudio.com.br", role: "manager", hasBackofficeUser: true },
        { id: "u-sup-1", name: "Matheus", email: "matheuswillock@gmail.com", role: "operator" },
        { id: "u-sup-2", name: "Bruno", email: "bruno@onsidemarketing.com.br", role: "manager" },
        { id: "u-sup-3", name: "Debora", email: "dtaytson@gmail.com", role: "operator" },
        { id: "u-sup-4", name: "Bruna", email: "bgeovanaa234@gmail.com", role: "operator" },
        { id: "u-sup-5", name: "Thuane", email: "thuane@onsidemarketing.com.br", role: "operator" },
        { id: "u-sup-6", name: "Marketing", email: "marketing@onsidemarketing.com.br", role: "operator" },
        { id: "u-sup-7", name: "Eduarda", email: "dudagora@gmail.com", role: "operator" },
      ],
    })

    const monthlyQuote = quoteRenewalCycle(monthly, ctx, NOW)
    expect(monthlyQuote.accountUsers.map((user) => user.email)).toEqual(["ana@corretora.com.br", "clara@corretora.com.br"])
    expect(monthlyQuote.billedUsers.map((user) => user.email)).toEqual(["ana@corretora.com.br", "clara@corretora.com.br"])
    expect(monthlyQuote.accountUsers.some((user) => "hasBackofficeUser" in user)).toBe(false)
    expect(monthlyQuote.extraUsersTotal).toBe(39.8)
    expect(resolveRevokedUserIds(monthlyQuote, ctx, ["u-op-1"])).toEqual(["u-adm-1"])

    const annualQuote = quoteRenewalCycle(annual, ctx, NOW)
    expect(annualQuote.unlimitedUsers).toBe(true)
    expect(annualQuote.accountUsers.map((user) => user.email)).toEqual(["ana@corretora.com.br", "clara@corretora.com.br"])
    expect(annualQuote.billedUsers).toEqual([])
    expect(annualQuote.extraUsersTotal).toBe(0)
  })
})

describe("usuários mantidos na renovação", () => {
  it("cobra só quem o master manteve, inclusive manager, e revoga o resto", () => {
    const quote = quoteRenewalCycle(monthly, account(), NOW, ["u-caio"])

    expect(quote.billedUsers.map((user) => user.id)).toEqual(["u-caio"])
    expect(quote.accountUsers).toHaveLength(2)
    expect(quote.extraUsersTotal).toBe(19.9)
    expect(resolveRevokedUserIds(quote, account(), ["u-caio"])).toEqual(["u-ana"])
  })

  it("sem escolha, mantém todos e não revoga ninguém", () => {
    const quote = quoteRenewalCycle(monthly, account(), NOW)

    expect(quote.billedUsers).toHaveLength(2)
    expect(resolveRevokedUserIds(quote, account(), undefined)).toEqual([])
  })

  it("prazo com ilimitado nunca revoga, mesmo com escolha parcial", () => {
    const quote = quoteRenewalCycle(annual, account(), NOW, [])

    expect(resolveRevokedUserIds(quote, account(), [])).toEqual([])
  })
})

describe("resolveActiveTeamAfterRevoke", () => {
  it("quem estava num time da conta passa para o time que sobrou em outra conta", () => {
    expect(resolveActiveTeamAfterRevoke({
      activeTeamId: "team-conta-a",
      revokedTeamIds: ["team-conta-a", "team-conta-a-2"],
      remainingTeamIds: ["team-conta-b"],
    })).toBe("team-conta-b")
  })

  it("quem estava num time de outra conta continua nele", () => {
    expect(resolveActiveTeamAfterRevoke({
      activeTeamId: "team-conta-b",
      revokedTeamIds: ["team-conta-a"],
      remainingTeamIds: ["team-conta-b"],
    })).toBe("team-conta-b")
  })

  it("sem nenhum time restante, fica sem time ativo", () => {
    expect(resolveActiveTeamAfterRevoke({
      activeTeamId: "team-conta-a",
      revokedTeamIds: ["team-conta-a"],
      remainingTeamIds: [],
    })).toBeNull()
  })
})

describe("resolveRenewedPeriod", () => {
  it("soma o prazo escolhido ao vencimento antigo e grava o ciclo", () => {
    const result = resolveRenewedPeriod({ cycle: "quarterly", currentDueDate: new Date("2026-11-01T03:00:00.000Z"), now: NOW })

    expect(result.nextDueDate.toISOString()).toBe("2027-02-01T03:00:00.000Z")
    expect(result.cycle).toBe("quarterly")
  })

  it("atraso maior que o prazo pago: o período conta da data do pagamento, não do vencimento antigo", () => {
    const currentDueDate = new Date("2026-08-01T03:00:00.000Z")

    expect(resolveRenewedPeriod({ cycle: "monthly", currentDueDate, now: NOW }).nextDueDate.toISOString()).toBe(
      "2026-12-07T12:00:00.000Z",
    )
    expect(resolveRenewedPeriod({ cycle: "quarterly", currentDueDate, now: NOW }).nextDueDate.toISOString()).toBe(
      "2027-02-07T12:00:00.000Z",
    )
  })

  it("o mesmo atraso cabe em um prazo maior: segue somando ao vencimento antigo", () => {
    const result = resolveRenewedPeriod({ cycle: "annual", currentDueDate: new Date("2026-08-01T03:00:00.000Z"), now: NOW })

    expect(result.nextDueDate.toISOString()).toBe("2027-08-01T03:00:00.000Z")
  })

  it("limite: só troca a data de início quando o período pago já teria terminado", () => {
    const endsNow = new Date("2026-10-07T12:00:00.000Z")
    const endsOneMsLater = new Date(endsNow.getTime() + 1)

    expect(resolveRenewedPeriod({ cycle: "monthly", currentDueDate: endsNow, now: NOW }).nextDueDate.toISOString()).toBe(
      "2026-12-07T12:00:00.000Z",
    )
    expect(
      resolveRenewedPeriod({ cycle: "monthly", currentDueDate: endsOneMsLater, now: NOW }).nextDueDate.toISOString(),
    ).toBe("2026-11-07T12:00:00.001Z")
  })

  it("a cotação mostra o mesmo período que o pagamento aplica", () => {
    for (const currentDueDate of [null, "2026-11-01T03:00:00.000Z", "2026-08-01T03:00:00.000Z", "2025-01-31T03:00:00.000Z"]) {
      const due = currentDueDate ? new Date(currentDueDate) : null
      for (const option of [monthly, annual]) {
        const quote = quoteRenewalCycle(option, account({ currentDueDate: due }), NOW)
        const applied = resolveRenewedPeriod({ cycle: option.cycle, currentDueDate: due, now: NOW })
        expect(quote.periodEnd).toBe(applied.nextDueDate.toISOString())
      }
    }
  })

  it("regularização antiga sem prazo segue 30 dias a partir do pagamento", () => {
    const result = resolveRenewedPeriod({ cycle: "one-time", currentDueDate: new Date("2026-11-01T03:00:00.000Z"), now: NOW })

    expect(result.nextDueDate.toISOString()).toBe("2026-12-07T12:00:00.000Z")
    expect(result.cycle).toBeNull()
  })
})

describe("addMonths", () => {
  it("preserva o fim do mês", () => {
    expect(addMonths(new Date("2026-01-31T03:00:00.000Z"), 1).toISOString()).toBe("2026-02-28T03:00:00.000Z")
  })
})

describe("reavaliação de times na renovação", () => {
  it("reduz o custo quando o master tinha 2 times e mantém apenas 1", () => {
    const quote = quoteRenewalCycle(monthly, account(), NOW, undefined, { keptTeamIds: ["t-1"] })

    expect(quote.accountTeams).toHaveLength(2)
    expect(quote.billedTeams).toEqual([])
    expect(quote.extraTeamsTotal).toBe(0)
    expect(quote.pixTotal).toBe(99.7)
    expect(resolveRevokedTeamIds(account(), ["t-1"])).toEqual(["t-2"])
  })

  it("permite adicionar mais de 1 novo time e cobra os adicionais além do incluído", () => {
    const quote = quoteRenewalCycle(
      monthly,
      account({ teams: [{ id: "t-1", name: "Corretora Exemplo" }] }),
      NOW,
      undefined,
      { keptTeamIds: ["t-1"], addedTeamNames: ["Time Sul", "Time Norte"] },
    )

    expect(quote.billedTeams).toEqual([{ name: "Time Sul" }, { name: "Time Norte" }])
    expect(quote.extraTeamsTotal).toBe(59.8)
    expect(quote.pixTotal).toBe(159.5)
  })
})

describe("adição de usuários na renovação", () => {
  it("cobra novos usuários em planos não anuais e ignora cobrança extra no anual (ilimitado)", () => {
    const base = account({ teams: [{ id: "t-1", name: "Corretora Exemplo" }], extraUsers: [] })
    const addedUsers = [
      { name: "Pedro Novo", email: "pedro@corretora.com.br", role: "operator" as const },
      { name: "Julia Nova", email: "julia@corretora.com.br", role: "manager" as const },
    ]

    const monthlyQuote = quoteRenewalCycle(monthly, base, NOW, undefined, { addedUsers })
    expect(monthlyQuote.billedUsers).toHaveLength(2)
    expect(monthlyQuote.extraUsersTotal).toBe(39.8)
    expect(monthlyQuote.pixTotal).toBe(99.7)

    const annualQuote = quoteRenewalCycle(annual, base, NOW, undefined, { addedUsers })
    expect(annualQuote.unlimitedUsers).toBe(true)
    expect(annualQuote.billedUsers).toEqual([])
    expect(annualQuote.extraUsersTotal).toBe(0)
    expect(annualQuote.pixTotal).toBe(599)
  })
})

describe("oferta mensal de R$ 69,90 no PIX (hasMonthlyPixOffer)", () => {
  const quarterly: SelfCheckoutCycleOption = {
    cycle: "quarterly",
    label: "Trimestral",
    months: 3,
    pixTotal: 274.2,
    monthlyEquivalent: 91.4,
    creditCardTotal: 289.2,
    maxInstallments: 3,
    extraUserMonthlyPrice: 19.9,
    extraTeamMonthlyPrice: 29.9,
  }

  it("não altera nada quando hasMonthlyPixOffer é false ou ausente", () => {
    const resolved = applyMonthlyPixOffer([monthly, quarterly], { hasMonthlyPixOffer: false })
    expect(resolved[0].pixTotal).toBe(59.9)
    expect(resolved[0].creditCardTotal).toBe(62.9)
    expect(resolved[1].pixTotal).toBe(274.2)
  })

  it("sobrescreve apenas o PIX do mensal para R$ 69,90 mantendo o preço original no cartão e os demais prazos", () => {
    const resolved = applyMonthlyPixOffer([monthly, quarterly], { hasMonthlyPixOffer: true })
    expect(resolved[0].pixTotal).toBe(MONTHLY_PIX_OFFER_PRICE)
    expect(resolved[0].monthlyEquivalent).toBe(MONTHLY_PIX_OFFER_PRICE)
    expect(resolved[0].creditCardTotal).toBe(62.9)
    expect(resolved[1].pixTotal).toBe(274.2)

    const quotes = quoteRenewal([monthly, quarterly], account({ hasMonthlyPixOffer: true }), NOW)
    // 69,90 (plano) + 39,80 (2 usuários) + 29,90 (1 time extra) = 139,60 no PIX
    expect(quotes[0].planPixTotal).toBe(69.9)
    expect(quotes[0].pixTotal).toBe(139.6)
    // Cartão mantém 62,90 + 39,80 + 29,90 = 132,60
    expect(quotes[0].planCardTotal).toBe(62.9)
    expect(quotes[0].cardTotal).toBe(132.6)
    // Trimestral inalterado
    expect(quotes[1].planPixTotal).toBe(274.2)
  })

  it("inclui o mensal de R$ 69,90 somente no PIX quando o catálogo não tem mensal", () => {
    const resolved = applyMonthlyPixOffer([quarterly, annual], { hasMonthlyPixOffer: true })
    expect(resolved.map((c) => c.cycle)).toEqual(["monthly", "quarterly", "annual"])
    expect(resolved[0].pixTotal).toBe(69.9)
    expect(resolved[0].creditCardTotal).toBeUndefined()
    expect(resolved[0].extraUserMonthlyPrice).toBe(19.9)
    expect(resolved[0].extraTeamMonthlyPrice).toBe(29.9)

    const quotes = quoteRenewal([quarterly, annual], account({ hasMonthlyPixOffer: true }), NOW)
    expect(quotes[0].cycle).toBe("monthly")
    expect(quotes[0].pixTotal).toBe(139.6)
    expect(quotes[0].cardTotal).toBeNull()
  })
})
