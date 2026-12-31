import { describe, expect, it } from "bun:test"
import { DEFAULT_DELETED_LEADS_FILTERS, serializeDeletedLeadsFilters, type DeletedLeadsFilters } from "./deletedLeadUrlFilters"
import {
  effectiveDeletedLeadsFilters,
  requestDeletedLeadsFilters,
  syncRequestedDeletedLeadsFilters,
} from "./deletedLeadRequestedFilters"

const withFilters = (patch: Partial<DeletedLeadsFilters>): DeletedLeadsFilters => ({
  ...DEFAULT_DELETED_LEADS_FILTERS,
  ...patch,
})
const keyOf = (filters: DeletedLeadsFilters) => serializeDeletedLeadsFilters(filters).toString()

const byManager = withFilters({ deletedBy: "manager-1" })
const byManagerAndSearch = withFilters({ deletedBy: "manager-1", q: "Maria" })
const byManagerKey = keyOf(byManager)
const byManagerAndSearchKey = keyOf(byManagerAndSearch)

describe("requestDeletedLeadsFilters", () => {
  it("o último pedido vira a base e as chaves em voo acumulam na ordem", () => {
    const first = requestDeletedLeadsFilters(null, byManager, byManagerKey)
    const second = requestDeletedLeadsFilters(first, byManagerAndSearch, byManagerAndSearchKey)

    expect(second.filters).toEqual(byManagerAndSearch)
    expect(second.pendingKeys).toEqual([byManagerKey, byManagerAndSearchKey])
  })
})

describe("syncRequestedDeletedLeadsFilters", () => {
  it("URL alcançando o primeiro de dois pedidos mantém o segundo como base", () => {
    const pending = requestDeletedLeadsFilters(
      requestDeletedLeadsFilters(null, byManager, byManagerKey),
      byManagerAndSearch,
      byManagerAndSearchKey,
    )

    const synced = syncRequestedDeletedLeadsFilters(pending, byManagerKey)

    expect(synced).toEqual({ filters: byManagerAndSearch, pendingKeys: [byManagerAndSearchKey] })
  })

  it("URL alcançando o último pedido encerra os pedidos em voo", () => {
    const pending = requestDeletedLeadsFilters(null, byManager, byManagerKey)

    expect(syncRequestedDeletedLeadsFilters(pending, byManagerKey)).toBeNull()
  })

  it("URL de outra origem (voltar, avançar, link) descarta os pedidos e a URL manda", () => {
    const pending = requestDeletedLeadsFilters(null, byManager, byManagerKey)

    expect(syncRequestedDeletedLeadsFilters(pending, keyOf(DEFAULT_DELETED_LEADS_FILTERS))).toBeNull()
  })

  it("sem pedido em voo não faz nada", () => {
    expect(syncRequestedDeletedLeadsFilters(null, byManagerKey)).toBeNull()
  })
});

describe("effectiveDeletedLeadsFilters", () => {
  it("sem pedido em voo a URL é a verdade", () => {
    expect(effectiveDeletedLeadsFilters(byManager, null, byManagerKey)).toBe(byManager)
  })

  it("com pedido em voo e a URL ainda no pedido anterior, mostra o último pedido", () => {
    const pending = requestDeletedLeadsFilters(
      requestDeletedLeadsFilters(null, byManager, byManagerKey),
      byManagerAndSearch,
      byManagerAndSearchKey,
    )

    expect(effectiveDeletedLeadsFilters(DEFAULT_DELETED_LEADS_FILTERS, pending, byManagerKey)).toBe(byManagerAndSearch)
  })

  it("navegação de volta com a URL fora dos pedidos em voo volta a mandar a URL, sem esperar a sincronização", () => {
    const pending = requestDeletedLeadsFilters(null, byManagerAndSearch, byManagerAndSearchKey)
    const back = withFilters({})

    expect(effectiveDeletedLeadsFilters(back, pending, keyOf(back))).toBe(back)
  })
})

describe("troca em sequência rápida", () => {
  it("a segunda troca parte da primeira, mesmo com a URL ainda não atualizada", () => {
    // Filtro por quem excluiu, depois busca: a busca não pode apagar o filtro por quem excluiu.
    const afterFilter = requestDeletedLeadsFilters(null, byManager, byManagerKey)
    const searchBase = afterFilter.filters
    const afterSearch = requestDeletedLeadsFilters(
      afterFilter,
      { ...searchBase, q: "Maria", page: 1 },
      keyOf({ ...searchBase, q: "Maria", page: 1 }),
    )

    expect(afterSearch.filters.deletedBy).toBe("manager-1")
    expect(afterSearch.filters.q).toBe("Maria")
  })
})
