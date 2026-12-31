import { describe, expect, it } from "bun:test"
import { quoteRenewalCycle, type RenewalAccount } from "./renewalQuote"

describe("quoteRenewalCycle with active feature addons", () => {
  const baseAccount: RenewalAccount = {
    extraUsers: [],
    teams: [
      { id: "team-1", name: "Matriz" },
      { id: "team-2", name: "Filial" },
    ],
    activeAddons: [
      {
        id: "addon-1",
        teamId: "team-1",
        teamName: "Matriz",
        featureSlug: "whatsapp",
        label: "WhatsApp Studio",
        monthlyPrice: 59.9,
      },
      {
        id: "addon-2",
        teamId: "team-2",
        teamName: "Filial",
        featureSlug: "whatsapp",
        label: "WhatsApp Studio",
        monthlyPrice: 59.9,
      },
    ],
    hasManualUnlimitedUsers: false,
    currentCycle: "quarterly",
    currentDueDate: new Date("2026-12-30T00:00:00.000Z"),
  }

  it("soma R$ 59,90/mês por time com add-on ativo multiplicado pelos meses do ciclo", () => {
    const quote = quoteRenewalCycle(
      {
        cycle: "quarterly",
        label: "Trimestral",
        months: 3,
        pixTotal: 300,
        monthlyEquivalent: 100,
        extraUserMonthlyPrice: 19.9,
        extraTeamMonthlyPrice: 99,
      },
      baseAccount,
      new Date("2026-12-30T00:00:00.000Z"),
    )

    expect(quote.billedAddons).toHaveLength(2)
    expect(quote.addonsTotal).toBe(359.4)
    // 300 (plano) + 99 (1 time extra) + 359.40 (2x WhatsApp Studio x 3 meses) = 758.40
    expect(quote.pixTotal).toBe(758.4)
  })

  it("remove a cobrança do add-on quando o time vinculado não é mantido na renovação", () => {
    const quote = quoteRenewalCycle(
      {
        cycle: "monthly",
        label: "Mensal",
        months: 1,
        pixTotal: 100,
        monthlyEquivalent: 100,
        extraUserMonthlyPrice: 19.9,
        extraTeamMonthlyPrice: 99,
      },
      baseAccount,
      new Date("2026-12-30T00:00:00.000Z"),
      undefined,
      { keptTeamIds: ["team-1"], addedTeamNames: [] },
    )

    expect(quote.billedAddons).toHaveLength(1)
    expect(quote.addonsTotal).toBe(59.9)
    expect(quote.pixTotal).toBe(159.9)
  })
})
