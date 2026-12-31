import { describe, expect, it } from "bun:test"
import { deletedLeadTriggerSelector, pickVisible } from "./deletedLeadFocus"

/** Candidato com a mesma leitura de visibilidade do DOM: sem caixas de layout, o elemento está oculto. */
function candidate(name: string, visible: boolean): { name: string; getClientRects: () => unknown[] } {
  return { name, getClientRects: () => (visible ? [{}] : []) }
}

describe("deletedLeadTriggerSelector", () => {
  it("aponta para o gatilho do lead pelo atributo data-deleted-lead-trigger", () => {
    expect(deletedLeadTriggerSelector("lead-123")).toBe('[data-deleted-lead-trigger="lead-123"]')
  })
})

describe("pickVisible", () => {
  it("escolhe o primeiro elemento visível e ignora a versão oculta (tabela x celular)", () => {
    const picked = pickVisible([candidate("tabela", false), candidate("celular", true), candidate("outro", true)])
    expect(picked?.name).toBe("celular")
  })

  it("sem nenhum visível devolve undefined", () => {
    expect(pickVisible([candidate("tabela", false)])).toBeUndefined()
    expect(pickVisible([])).toBeUndefined()
  })
})
