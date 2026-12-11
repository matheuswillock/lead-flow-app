import { EMPTY_FILTERS, facetCounts, type CatalogTable, type FilterKey, type SimulationFilters } from "./planSimulator"

export type EmptySimulationDiagnosis = {
  /** true: o pedido está errado (UF, vidas, faixa de valor ou valor de filtro). false: o pedido é válido, só não há plano. */
  invalid: boolean
  message: string
}

type Input = {
  tables: readonly CatalogTable[]
  uf: string
  filters: SimulationFilters
  result: { totalVidas: number; ocultosPorVidas: number; ocultosPorValor: number }
}

const FILTER_LABELS: Record<FilterKey, string> = {
  acomodacoes: "acomodacoes",
  coparticipacoes: "coparticipacoes",
  contratacoes: "contratacoes",
}

/** Explica por que a simulação voltou sem planos, separando pedido inválido de ausência de plano. */
export function diagnoseEmptySimulation({ tables, uf, filters, result }: Input): EmptySimulationDiagnosis {
  if (result.totalVidas === 0) {
    return { invalid: true, message: "Informe ao menos 1 vida em alguma das 10 faixas etárias." }
  }

  const { valorMin, valorMax } = filters
  if (valorMin != null && valorMax != null && valorMin > valorMax) {
    return { invalid: true, message: `valorMin (${valorMin}) não pode ser maior que valorMax (${valorMax}).` }
  }

  const inState = tables.filter((table) => table.estado === uf)
  if (inState.length === 0) {
    return { invalid: true, message: `A UF '${uf}' não tem planos no catálogo.` }
  }

  const options = facetCounts(inState, uf, EMPTY_FILTERS, new Map())
  const unknown = (Object.keys(FILTER_LABELS) as FilterKey[]).flatMap((key) => {
    const bad = filters[key].filter((value) => !(value in options[key]))
    return bad.length ? [`${FILTER_LABELS[key]}: ${bad.join(", ")} (opções: ${Object.keys(options[key]).join(", ")})`] : []
  })
  if (unknown.length > 0) {
    return { invalid: true, message: `Valores de filtro inexistentes em ${uf}. ${unknown.join("; ")}.` }
  }

  if (result.ocultosPorVidas > 0 && result.ocultosPorValor === 0) {
    const min = Math.min(...inState.map((table) => table.vidasMin))
    const max = Math.max(...inState.map((table) => table.vidasMax))
    return {
      invalid: false,
      message: `Nenhum plano aceita ${result.totalVidas} vidas em ${uf}: as tabelas do catálogo aceitam de ${min} a ${max} vidas.`,
    }
  }

  if (result.ocultosPorValor > 0) {
    return { invalid: false, message: `A faixa de valor informada exclui todos os planos (${result.ocultosPorValor} ficaram fora dela).` }
  }

  return { invalid: false, message: "Nenhum plano atende à combinação de filtros informada." }
}
