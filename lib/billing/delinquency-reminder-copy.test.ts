import { describe, expect, test } from "bun:test"
import { getDelinquencyReminderCopy } from "./delinquency-reminder-copy"

describe("getDelinquencyReminderCopy", () => {
  test("aviso diário com remainingDays informa em quantos dias a assinatura será encerrada", () => {
    const threeDays = getDelinquencyReminderCopy("grace_started", { graceUntilLabel: "09/12/2026", remainingDays: 3 })
    expect(threeDays.subject).toBe("Corretor Studio — Em 3 dias sua assinatura será encerrada")
    expect(threeDays.headline).toBe("Em 3 dias sua assinatura será encerrada")
    expect(threeDays.bodyText).toContain("em 3 dias (acesso completo até 09/12/2026) a assinatura será encerrada")
    expect(threeDays.readOnlyDisclaimer).toContain("Seus dados continuam salvos")
    expect(threeDays.readOnlyDisclaimer).toContain("somente leitura")

    const oneDay = getDelinquencyReminderCopy("grace_started", { graceUntilLabel: "09/12/2026", remainingDays: 1 })
    expect(oneDay.subject).toBe("Corretor Studio — Em 1 dia sua assinatura será encerrada")
    expect(oneDay.headline).toBe("Em 1 dia sua assinatura será encerrada")
  })

  test("aviso do início da carência sem remainingDays mantém texto de fallback", () => {
    const copy = getDelinquencyReminderCopy("grace_started", { graceUntilLabel: "10/12/2026" })

    expect(copy.subject).toBe("Corretor Studio — O período do seu plano está se encerrando")
    expect(copy.bodyText).toContain("acesso completo até 10/12/2026")
    expect(copy.bodyText).toContain("mensal, trimestral, semestral ou anual")
    expect(copy.bodyText).toContain("usuários e times adicionais")
    expect(copy.readOnlyDisclaimer).toContain("Seus dados continuam salvos")
  })

  test("aviso do último dia da carência avisa do encerramento e inclui disclaimer de leitura", () => {
    const copy = getDelinquencyReminderCopy("grace_last_day", { graceUntilLabel: "10/12/2026" })

    expect(copy.headline).toBe("Último dia antes do modo somente leitura")
    expect(copy.bodyText).toContain("último dia do período de carência (até 10/12/2026)")
    expect(copy.readOnlyDisclaimer).toContain("Seus dados continuam salvos")
    expect(copy.readOnlyDisclaimer).toContain("somente leitura")
  })

  test("sem a data, o aviso da carência ainda faz sentido", () => {
    expect(getDelinquencyReminderCopy("grace_started").bodyText).toContain("até o fim da carência")
  })

  test("os dois avisos têm texto diferente", () => {
    expect(getDelinquencyReminderCopy("grace_started")).not.toEqual(getDelinquencyReminderCopy("grace_last_day"))
  })

  test("nenhum aviso manda o cliente falar com o time de assinaturas para pagar", () => {
    for (const tier of ["grace_started", "grace_last_day"] as const) {
      expect(getDelinquencyReminderCopy(tier).bodyText).not.toContain("time de assinaturas")
    }
  })
})
