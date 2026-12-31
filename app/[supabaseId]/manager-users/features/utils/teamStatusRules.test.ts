import { describe, expect, test } from "bun:test"
import { findInvalidLeadTimes, haveRulesChanged, newCombinedRule, toRulesDraft, toRulesPayload } from "./teamStatusRules"

const saved = toRulesDraft({
  disabledStatuses: ["scheduled", "no_show"],
  leadTimeRules: [{ status: "scheduled", leadTimeValue: 3, leadTimeUnit: "days" }],
})

describe("regras de status do time", () => {
  test("marcar e desmarcar o mesmo status não conta como mudança", () => {
    expect(haveRulesChanged(saved, { ...saved, disabledStatuses: ["no_show", "scheduled"] })).toBe(false)
    expect(haveRulesChanged(saved, { ...saved, disabledStatuses: ["no_show"] })).toBe(true)
  })

  test("prazo vazio, zero ou quebrado é apontado e não vai para a API", () => {
    const draft = {
      ...saved,
      leadTimes: {
        a: { value: "", unit: "hours" as const },
        b: { value: "0", unit: "hours" as const },
        c: { value: "1.5", unit: "days" as const },
        d: { value: "2", unit: "days" as const },
      },
    }
    expect(findInvalidLeadTimes(draft)).toEqual(["a", "b", "c"])
    expect(toRulesPayload(draft).leadTimeRules).toEqual([{ status: "d", leadTimeValue: 2, leadTimeUnit: "days" }])
  })

  test("regra combinada vai sem o id da tela e com mensagem vazia como nula", () => {
    const draft = { ...saved, combinedRules: [{ ...newCombinedRule("nova-1"), confirmationMessage: "  " }] }
    expect(toRulesPayload(draft).combinedRules).toEqual([
      {
        targetStatus: "invoicePayment",
        requiredStatus: "dps_agreement",
        requireConfirmation: false,
        confirmationMessage: null,
        isEnabled: true,
      },
    ])
  })
})
