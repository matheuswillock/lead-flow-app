import { describe, expect, it } from "bun:test"
import type { RecurringCharge } from "./contracts"
import { decideRecurrenceCutover, nextDateKey, saoPauloDateKey } from "./recurrence-cutover"

const base = { today: "2027-01-10", graceStart: "2027-01-05", observedFrom: "2027-01-01", nextDueDate: null }
const charge = (externalId: string, dueDate: string, status: RecurringCharge["status"]): RecurringCharge => ({
  externalId,
  dueDate,
  status,
})

describe("decideRecurrenceCutover", () => {
  it("passa ao provedor ativo o ciclo que venceu sem pagamento e cancela antes as cobranças em aberto", () => {
    const decision = decideRecurrenceCutover({
      ...base,
      charges: [charge("c-dez", "2026-12-09", "PAID"), charge("c-jan", "2027-01-09", "OPEN"), charge("c-fev", "2027-02-09", "OPEN")],
    })
    expect(decision).toEqual({ kind: "route", cycleKey: "2027-01-09", dueChargeIds: ["c-jan"], futureChargeIds: ["c-fev"] })
  })

  it("antes do vencimento não mexe: a cobrança que vence hoje segue pagável", () => {
    const decision = decideRecurrenceCutover({ ...base, charges: [charge("c-jan", "2027-01-10", "OPEN")], nextDueDate: "2027-02-10" })
    expect(decision).toEqual({ kind: "wait", nextCheckOn: "2027-01-11" })
  })

  it("histórico pago antes de acompanhar a recorrência não dispara a troca", () => {
    const decision = decideRecurrenceCutover({
      ...base,
      charges: [charge("c-dez", "2026-12-20", "PAID")],
      nextDueDate: "2027-03-20",
    })
    expect(decision).toEqual({ kind: "wait", nextCheckOn: "2027-03-21" })
  })

  it("ciclo que venceu pago no provedor antigo para a emissão e espera a próxima emitida vencer", () => {
    const decision = decideRecurrenceCutover({
      ...base,
      charges: [charge("c-jan", "2027-01-09", "PAID"), charge("c-fev", "2027-02-09", "OPEN")],
      nextDueDate: "2027-03-09",
    })
    expect(decision).toEqual({ kind: "stop", nextCheckOn: "2027-02-10" })
  })

  it("ciclo pago adiantado só é acompanhado até o vencimento dele", () => {
    const decision = decideRecurrenceCutover({
      ...base,
      charges: [charge("c-fev", "2027-02-09", "PAID")],
      nextDueDate: "2027-03-09",
    })
    expect(decision).toEqual({ kind: "wait", nextCheckOn: "2027-02-10" })
  })

  it("recorrência parada: o ciclo seguinte, sem cobrança emitida, passa no dia seguinte ao vencimento", () => {
    expect(
      decideRecurrenceCutover({ ...base, charges: [charge("c-dez", "2026-12-09", "PAID")], nextDueDate: "2027-01-09" }),
    ).toEqual({ kind: "route", cycleKey: "2027-01-09", dueChargeIds: [], futureChargeIds: [] })
  })

  it("dívida anterior à carência fica com a regularização", () => {
    expect(decideRecurrenceCutover({ ...base, charges: [charge("c-nov", "2026-11-09", "OPEN")] })).toEqual({ kind: "park" })
  })

  it("ignora cobrança fechada e sem data válida", () => {
    const decision = decideRecurrenceCutover({
      ...base,
      charges: [charge("x", "2027-01-08", "CLOSED"), charge("y", "", "OPEN")],
      nextDueDate: "2027-04-01",
    })
    expect(decision).toEqual({ kind: "wait", nextCheckOn: "2027-04-02" })
  })
})

describe("datas", () => {
  it("vira o mês e o ano", () => {
    expect(nextDateKey("2026-12-31")).toBe("2027-01-01")
  })

  it("usa o dia de São Paulo, não o UTC", () => {
    expect(saoPauloDateKey(new Date("2027-01-10T02:00:00.000Z"))).toBe("2027-01-09")
    expect(saoPauloDateKey(new Date("2027-01-10T12:00:00.000Z"), -5)).toBe("2027-01-05")
  })
})
