import { describe, expect, it } from "bun:test"
import { buildQueryFromRules, extractActivePathKeys, makeRule } from "@/app/[supabaseId]/components/header-filters/adapters/adapterHelpers"
import {
  deletedLeadValuesToFilterQuery,
  filterQueryToDeletedLeadValues,
  serializeDeletedLeadRuleValues,
  type DeletedLeadRuleValues,
} from "./deletedLeadFilterQuery"

const EMPTY: DeletedLeadRuleValues = { from: "", to: "", deletedBy: "", sdr: "", closer: "", status: "", source: "", expiresInDays: null }

describe("filtros da lixeira no formato RE UI", () => {
  it("sem filtro não há etiqueta", () => {
    expect(extractActivePathKeys(deletedLeadValuesToFilterQuery(EMPTY)).size).toBe(0)
  })

  it("todos os filtros vão e voltam sem perda, inclusive 'Expira hoje' (0)", () => {
    const values: DeletedLeadRuleValues = {
      from: "2026-12-01",
      to: "2026-12-20",
      deletedBy: "autor",
      sdr: "sdr",
      closer: "closer",
      status: "scheduled",
      source: "mcp",
      expiresInDays: 0,
    }
    expect(filterQueryToDeletedLeadValues(deletedLeadValuesToFilterQuery(values))).toEqual(values)
  })

  it("filtro recém-adicionado, ainda sem valor, não filtra nada", () => {
    const draft = buildQueryFromRules([makeRule(["sdr"], "is", undefined), makeRule(["period"], "between", undefined), makeRule(["expiresInDays"], "is", undefined)])
    expect(filterQueryToDeletedLeadValues(draft)).toEqual(EMPTY)
  })

  it("a busca não entra na chave: digitar não descarta o filtro em montagem", () => {
    const withSearch = { ...EMPTY, q: "ana" } as DeletedLeadRuleValues
    expect(serializeDeletedLeadRuleValues(withSearch)).toBe(serializeDeletedLeadRuleValues(EMPTY))
  })
})
