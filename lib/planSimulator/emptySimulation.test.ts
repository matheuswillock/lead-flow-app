import { describe, expect, it } from "bun:test"
import { diagnoseEmptySimulation } from "./emptySimulation"
import { EMPTY_FILTERS, type CatalogTable, type SimulationFilters } from "./planSimulator"

const precos = { "00-18": 100, "19-23": 120, "24-28": 140, "29-33": 160, "34-38": 180, "39-43": 200, "44-48": 220, "49-53": 240, "54-58": 260, "59-199": 300 }

function table(overrides: Partial<CatalogTable> = {}): CatalogTable {
  return {
    chave: "a",
    estado: "SP",
    operatorName: "Amil",
    planoId: 1,
    plano: "Plano",
    tabela: "Tabela",
    acomodacao: "Apartamento",
    contratacao: "Livre",
    coparticipacao: "Sem coparticipação",
    aceitaMei: false,
    vidasMin: 1,
    vidasMax: 29,
    precos,
    ...overrides,
  }
}

const oneLife = [0, 0, 1, 0, 0, 0, 0, 0, 0, 0]

function diagnose(
  overrides: { uf?: string; lives?: number[]; filters?: Partial<SimulationFilters>; tables?: CatalogTable[]; ocultosPorVidas?: number; ocultosPorValor?: number } = {},
) {
  const lives = overrides.lives ?? oneLife
  return diagnoseEmptySimulation({
    tables: overrides.tables ?? [table()],
    uf: overrides.uf ?? "SP",
    filters: { ...EMPTY_FILTERS, ...overrides.filters },
    result: {
      totalVidas: lives.reduce((sum, n) => sum + n, 0),
      ocultosPorVidas: overrides.ocultosPorVidas ?? 0,
      ocultosPorValor: overrides.ocultosPorValor ?? 0,
    },
  })
}

describe("diagnoseEmptySimulation", () => {
  it("trata zero vidas como pedido inválido", () => {
    const result = diagnose({ lives: new Array(10).fill(0) })
    expect(result.invalid).toBe(true)
    expect(result.message).toContain("ao menos 1 vida")
  })

  it("trata valorMin maior que valorMax como pedido inválido", () => {
    const result = diagnose({ filters: { valorMin: 500, valorMax: 100 } })
    expect(result.invalid).toBe(true)
    expect(result.message).toContain("valorMin")
  })

  it("trata UF sem catálogo como pedido inválido", () => {
    const result = diagnose({ uf: "XX", tables: [] })
    expect(result.invalid).toBe(true)
    expect(result.message).toContain("XX")
  })

  it("lista as opções quando o filtro tem valor inexistente", () => {
    const result = diagnose({ filters: { acomodacoes: ["Inexistente"] } })
    expect(result.invalid).toBe(true)
    expect(result.message).toContain("Inexistente")
    expect(result.message).toContain("Apartamento")
  })

  it("explica o limite de vidas quando nenhuma tabela aceita o total", () => {
    const result = diagnose({ lives: [0, 0, 30, 0, 0, 0, 0, 0, 0, 0], ocultosPorVidas: 1 })
    expect(result.invalid).toBe(false)
    expect(result.message).toContain("30 vidas")
    expect(result.message).toContain("29")
  })

  it("explica quando a faixa de valor exclui todos os planos", () => {
    const result = diagnose({ filters: { valorMin: 1, valorMax: 2 }, ocultosPorValor: 1 })
    expect(result.invalid).toBe(false)
    expect(result.message).toContain("faixa de valor")
  })

  it("explica que a combinação de filtros não tem plano quando os pedidos são válidos", () => {
    const result = diagnose({ filters: { mei: true } })
    expect(result.invalid).toBe(false)
    expect(result.message).toContain("filtros")
  })
})
