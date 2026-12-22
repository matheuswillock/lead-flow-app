import { describe, expect, it } from "bun:test"
import {
  DEFAULT_DELETED_LEADS_FILTERS,
  changeDeletedLeadsFilter,
  countActiveDeletedLeadsFilters,
  parseDeletedLeadsFilters,
  resolvePageForTotal,
  serializeDeletedLeadsFilters,
} from "./deletedLeadUrlFilters"

const SDR_ID = "11111111-1111-4111-8111-111111111111"

describe("parseDeletedLeadsFilters", () => {
  it("usa os padrões quando a URL não tem parâmetros", () => {
    expect(parseDeletedLeadsFilters(new URLSearchParams(""))).toEqual(DEFAULT_DELETED_LEADS_FILTERS)
  })

  it("aceita 10, 25, 50 e 100 por página e volta ao padrão fora deles", () => {
    expect(parseDeletedLeadsFilters(new URLSearchParams("pageSize=50")).pageSize).toBe(50)
    expect(parseDeletedLeadsFilters(new URLSearchParams("pageSize=30")).pageSize).toBe(25)
    expect(parseDeletedLeadsFilters(new URLSearchParams("pageSize=abc")).pageSize).toBe(25)
  })

  it("página inválida volta para a primeira", () => {
    expect(parseDeletedLeadsFilters(new URLSearchParams("page=0")).page).toBe(1)
    expect(parseDeletedLeadsFilters(new URLSearchParams("page=abc")).page).toBe(1)
    expect(parseDeletedLeadsFilters(new URLSearchParams("page=3")).page).toBe(3)
  })

  it("ordenação e direção fora da lista voltam ao padrão", () => {
    const parsed = parseDeletedLeadsFilters(new URLSearchParams("sort=nome&dir=cima"))
    expect(parsed.sort).toBe("deletedAt")
    expect(parsed.dir).toBe("desc")
    expect(parseDeletedLeadsFilters(new URLSearchParams("sort=purgeAfter&dir=asc"))).toMatchObject({
      sort: "purgeAfter",
      dir: "asc",
    })
  })

  it("descarta quem excluiu que não é um id", () => {
    expect(parseDeletedLeadsFilters(new URLSearchParams("deletedBy=nao-e-id")).deletedBy).toBe("")
    expect(parseDeletedLeadsFilters(new URLSearchParams(`sdr=${SDR_ID}`)).sdr).toBe(SDR_ID)
  })

  it("lê período e prazo", () => {
    const parsed = parseDeletedLeadsFilters(new URLSearchParams("from=2026-12-01&to=2026-12-22&expiresInDays=7"))
    expect(parsed).toMatchObject({ from: "2026-12-01", to: "2026-12-22", expiresInDays: 7 })
  })

  it("descarta data que não existe no calendário", () => {
    expect(parseDeletedLeadsFilters(new URLSearchParams("from=2026-02-31")).from).toBe("")
    expect(parseDeletedLeadsFilters(new URLSearchParams("to=22/12/2026")).to).toBe("")
  })

  it("origem fora da lista é descartada e a busca é aparada", () => {
    expect(parseDeletedLeadsFilters(new URLSearchParams("source=planilha")).source).toBe("")
    expect(parseDeletedLeadsFilters(new URLSearchParams("source=automation")).source).toBe("automation")
    expect(parseDeletedLeadsFilters(new URLSearchParams("q=%20joao%20")).q).toBe("joao")
  })
})

describe("serializeDeletedLeadsFilters", () => {
  it("omite os valores padrão e vazios", () => {
    expect(serializeDeletedLeadsFilters(DEFAULT_DELETED_LEADS_FILTERS).toString()).toBe("")
  })

  it("mantém só os filtros ativos, com os nomes que a API recebe", () => {
    const query = serializeDeletedLeadsFilters({
      ...DEFAULT_DELETED_LEADS_FILTERS,
      page: 2,
      pageSize: 50,
      deletedBy: SDR_ID,
      expiresInDays: 0,
    })
    expect(query.get("page")).toBe("2")
    expect(query.get("pageSize")).toBe("50")
    expect(query.get("deletedBy")).toBe(SDR_ID)
    expect(query.get("expiresInDays")).toBe("0")
    expect(query.has("sort")).toBe(false)
    expect(query.has("q")).toBe(false)
  })

  it("ida e volta preserva os filtros", () => {
    const filters = { ...DEFAULT_DELETED_LEADS_FILTERS, q: "Ana", source: "radar", expiresInDays: 7 as const }
    expect(parseDeletedLeadsFilters(serializeDeletedLeadsFilters(filters))).toEqual(filters)
  })
})

describe("changeDeletedLeadsFilter", () => {
  it("trocar um filtro volta para a primeira página", () => {
    const onPageThree = { ...DEFAULT_DELETED_LEADS_FILTERS, page: 3 }
    expect(changeDeletedLeadsFilter(onPageThree, "source", "radar").page).toBe(1)
    expect(changeDeletedLeadsFilter(onPageThree, "source", "radar").source).toBe("radar")
  })

  it("trocar o tamanho da página também volta para a primeira", () => {
    const onPageThree = { ...DEFAULT_DELETED_LEADS_FILTERS, page: 3 }
    expect(changeDeletedLeadsFilter(onPageThree, "pageSize", 100)).toMatchObject({ page: 1, pageSize: 100 })
  })

  it("trocar de página mantém os filtros", () => {
    const filtered = { ...DEFAULT_DELETED_LEADS_FILTERS, q: "Ana" }
    expect(changeDeletedLeadsFilter(filtered, "page", 2)).toMatchObject({ page: 2, q: "Ana" })
  })
})

describe("página fora do total", () => {
  it("página acima da última vai para a última quando há leads", () => {
    expect(resolvePageForTotal({ page: 5, total: 26, totalPages: 2 })).toBe(2)
  })

  it("página dentro do total fica como está", () => {
    expect(resolvePageForTotal({ page: 2, total: 26, totalPages: 2 })).toBe(2)
  })

  it("sem leads volta para a primeira, sem correção em loop", () => {
    expect(resolvePageForTotal({ page: 3, total: 0, totalPages: 1 })).toBe(1)
  })
})

describe("countActiveDeletedLeadsFilters", () => {
  it("conta só filtros, não paginação nem ordenação", () => {
    expect(countActiveDeletedLeadsFilters(DEFAULT_DELETED_LEADS_FILTERS)).toBe(0)
    expect(
      countActiveDeletedLeadsFilters({ ...DEFAULT_DELETED_LEADS_FILTERS, page: 4, pageSize: 10, dir: "asc" }),
    ).toBe(0)
    expect(countActiveDeletedLeadsFilters({ ...DEFAULT_DELETED_LEADS_FILTERS, q: "Ana", source: "radar" })).toBe(2)
  })
})
