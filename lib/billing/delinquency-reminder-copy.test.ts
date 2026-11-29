import { describe, expect, test } from "bun:test"
import { getDelinquencyReminderCopy } from "./delinquency-reminder-copy"

describe("getDelinquencyReminderCopy", () => {
  test("degrau de somente leitura (dias 6 a 15) informa somente leitura nos recursos contratados sem prometer corte total", () => {
    const copy = getDelinquencyReminderCopy("crm_only")

    expect(copy.subject).toBe("Corretor Studio — Sua conta está em modo somente leitura")
    expect(copy.headline).toBe("Sua conta está em modo somente leitura")
    expect(copy.bodyText).toContain("recursos já contratados")
    expect(copy.bodyText).toContain("Regularize o pagamento")
    expect(copy.bodyText).not.toContain("CRM e a Carteira")
    expect(`${copy.subject} ${copy.headline}`).not.toContain("pausado")
  })

  test("degrau após 15 dias mantém somente leitura nos recursos contratados (pausa só se suspensa/cancelada)", () => {
    const copy = getDelinquencyReminderCopy("cut_off")

    expect(copy.subject).toBe("Corretor Studio — Lembrete de regularização da sua assinatura")
    expect(copy.headline).toBe("Sua conta segue em modo somente leitura")
    expect(copy.bodyText).toContain("recursos já contratados")
    expect(copy.bodyText).toContain("Regularize o pagamento")
  })

  test("aviso do início da carência diz que o acesso segue completo, até quando, e o que a renovação mostra", () => {
    const copy = getDelinquencyReminderCopy("grace_started", { graceUntilLabel: "10/12/2026" })

    expect(copy.subject).toBe("Corretor Studio — O período do seu plano está se encerrando")
    expect(copy.bodyText).toContain("acesso completo até 10/12/2026")
    expect(copy.bodyText).toContain("mensal, trimestral, semestral ou anual")
    expect(copy.bodyText).toContain("usuários e times adicionais")
  })

  test("aviso do último dia da carência avisa do modo somente leitura", () => {
    const copy = getDelinquencyReminderCopy("grace_last_day", { graceUntilLabel: "10/12/2026" })

    expect(copy.headline).toBe("Último dia antes do modo somente leitura")
    expect(copy.bodyText).toContain("último dia do período de carência (até 10/12/2026)")
    expect(copy.bodyText).toContain("somente leitura")
  })

  test("sem a data, o aviso da carência ainda faz sentido", () => {
    expect(getDelinquencyReminderCopy("grace_started").bodyText).toContain("até o fim da carência")
  })

  test("os dois degraus têm texto diferente", () => {
    expect(getDelinquencyReminderCopy("crm_only")).not.toEqual(getDelinquencyReminderCopy("cut_off"))
  })

  test("nenhum degrau manda o cliente falar com o time de assinaturas para pagar", () => {
    for (const tier of ["crm_only", "cut_off"] as const) {
      expect(getDelinquencyReminderCopy(tier).bodyText).not.toContain("time de assinaturas")
    }
  })
})
