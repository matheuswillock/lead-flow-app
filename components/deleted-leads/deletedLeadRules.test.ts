import { describe, expect, it } from "bun:test"
import {
  auditActorLabel,
  auditChangedFieldLabel,
  auditEventLabel,
  countdownLabel,
  countdownPhrase,
  countdownTone,
  formatSaoPauloDateTime,
  formatSaoPauloTime,
  sidePanelIsOpen,
} from "./deletedLeadRules"

describe("countdownPhrase", () => {
  it("diz Expira em antes do prazo, para a lista do celular", () => {
    expect(countdownPhrase(30)).toBe("Expira em 30 dias")
    expect(countdownPhrase(1)).toBe("Expira em 1 dia")
    expect(countdownPhrase(5)).toBe("Expira em 5 dias")
  })

  it("mantém Expira hoje no último dia e travessão sem prazo", () => {
    expect(countdownPhrase(0)).toBe("Expira hoje")
    expect(countdownPhrase(null)).toBe("—")
  })
})

describe("sidePanelIsOpen", () => {
  it("abre só com um lead selecionado e nenhum diálogo por cima", () => {
    expect(sidePanelIsOpen(true, [false, false])).toBe(true)
  })

  it("fecha enquanto um diálogo de restaurar ou excluir está aberto", () => {
    expect(sidePanelIsOpen(true, [true, false])).toBe(false)
    expect(sidePanelIsOpen(true, [false, true])).toBe(false)
  })

  it("sem lead selecionado não abre", () => {
    expect(sidePanelIsOpen(false, [false, false])).toBe(false)
  })
})

describe("countdownTone", () => {
  it("não destaca prazo longo", () => {
    expect(countdownTone(8)).toBe("normal")
    expect(countdownTone(30)).toBe("normal")
  })

  it("destaca a partir de 7 dias", () => {
    expect(countdownTone(7)).toBe("soon")
    expect(countdownTone(1)).toBe("soon")
  })

  it("marca o último dia como expira hoje", () => {
    expect(countdownTone(0)).toBe("today")
  })

  it("sem prazo não destaca", () => {
    expect(countdownTone(null)).toBe("none")
  })
})

describe("countdownLabel", () => {
  it("usa Expira hoje no último dia", () => {
    expect(countdownLabel(0)).toBe("Expira hoje")
  })

  it("distingue singular e plural", () => {
    expect(countdownLabel(1)).toBe("1 dia")
    expect(countdownLabel(12)).toBe("12 dias")
  })

  it("sem prazo mostra travessão", () => {
    expect(countdownLabel(null)).toBe("—")
  })
})

describe("auditActorLabel", () => {
  it("mostra o nome de quem fez a ação", () => {
    expect(auditActorLabel("Maria Souza", "app")).toBe("Maria Souza")
  })

  it("nome da origem automática quando não há autor", () => {
    expect(auditActorLabel(null, "automation")).toBe("Automação")
    expect(auditActorLabel(null, "cron")).toBe("Rotina automática")
  })

  it("autor nulo sem origem conhecida vira Autor não identificado", () => {
    expect(auditActorLabel(null, null)).toBe("Autor não identificado")
    expect(auditActorLabel(null, "app")).toBe("Autor não identificado")
    expect(auditActorLabel(null, "origem-desconhecida")).toBe("Autor não identificado")
  })

  it("nome em branco conta como ausente", () => {
    expect(auditActorLabel("   ", "automation")).toBe("Automação")
  })
})

describe("auditEventLabel", () => {
  it("evento do próprio lead", () => {
    expect(auditEventLabel("CREATE", "lead")).toBe("Lead criado")
    expect(auditEventLabel("UPDATE", "lead")).toBe("Lead alterado")
    expect(auditEventLabel("SOFT_DELETE", "lead")).toBe("Lead excluído")
    expect(auditEventLabel("RESTORE", "lead")).toBe("Lead restaurado")
    expect(auditEventLabel("MERGE", "lead")).toBe("Lead mesclado")
    expect(auditEventLabel("PURGE", "lead")).toBe("Lead excluído definitivamente")
  })

  it("áreas filhas dizem o que aconteceu com o item", () => {
    expect(auditEventLabel("CREATE", "schedule")).toBe("Agendamento criado")
    expect(auditEventLabel("CREATE", "tag")).toBe("Tag adicionada")
    expect(auditEventLabel("DELETE", "tag")).toBe("Tag removida")
    expect(auditEventLabel("CREATE", "task")).toBe("Tarefa criada")
    expect(auditEventLabel("UPDATE", "task")).toBe("Tarefa alterada")
    expect(auditEventLabel("DELETE", "task")).toBe("Tarefa removida")
  })

  it("sem evento ou área conhecida vira Movimentação", () => {
    expect(auditEventLabel(null, null)).toBe("Movimentação")
    expect(auditEventLabel("CREATE", "fora-da-lista")).toBe("Movimentação")
  })
})

describe("auditChangedFieldLabel", () => {
  it("troca de SDR, closer e time sem expor o id", () => {
    expect(auditChangedFieldLabel("sdr")).toBe("SDR alterado")
    expect(auditChangedFieldLabel("closer")).toBe("Closer alterado")
    expect(auditChangedFieldLabel("team")).toBe("Time alterado")
  })

  it("campo fora da lista não aparece", () => {
    expect(auditChangedFieldLabel("sdrProfileIdCru")).toBeNull()
  })
})

describe("datas em America/Sao_Paulo", () => {
  it("data e hora de São Paulo (UTC-3)", () => {
    expect(formatSaoPauloDateTime("2026-12-22T15:30:00.000Z")).toBe("22/12/2026 12:30")
  })

  it("virada do dia respeita o fuso", () => {
    expect(formatSaoPauloDateTime("2026-12-23T01:10:00.000Z")).toBe("22/12/2026 22:10")
  })

  it("só o horário", () => {
    expect(formatSaoPauloTime("2026-12-22T18:05:00.000Z")).toBe("15:05")
  })
})
