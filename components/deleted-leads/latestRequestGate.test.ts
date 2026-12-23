import { describe, expect, it } from "bun:test"
import { createLatestRequestGate } from "./latestRequestGate"

describe("createLatestRequestGate", () => {
  it("só a requisição mais recente é a atual", () => {
    const gate = createLatestRequestGate()
    const first = gate.begin()
    const second = gate.begin()
    expect(gate.isLatest(first)).toBe(false)
    expect(gate.isLatest(second)).toBe(true)
  })

  it("filtro A lento, depois B: a resposta atrasada de A não vale", () => {
    const gate = createLatestRequestGate()
    const requestA = gate.begin()
    const requestB = gate.begin()
    expect(gate.isLatest(requestB)).toBe(true)
    expect(gate.isLatest(requestA)).toBe(false)
  })

  it("A, depois B, depois volta para A: a resposta de B não entra e a nova A é a atual", () => {
    const gate = createLatestRequestGate()
    const firstA = gate.begin()
    const requestB = gate.begin()
    const secondA = gate.begin()
    expect(gate.isLatest(firstA)).toBe(false)
    expect(gate.isLatest(requestB)).toBe(false)
    expect(gate.isLatest(secondA)).toBe(true)
  })
})
