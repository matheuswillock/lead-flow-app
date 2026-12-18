import type {
  FilterLabels,
  FilterOperator,
} from "@/components/reui/filters/filters-types";
import type { FilterOperatorLabels } from "@/components/reui/filters/filters-operators";

export const HEADER_FILTER_LABELS: Partial<FilterLabels> = {
  addFilter: "Filtro",
  advancedFilter: "Filtro avançado",
  showRecords: "Exibir registros que atendem",
  builderEmpty: "Nenhum filtro aplicado",
  builderEmptyHint: "Adicione um filtro para refinar os resultados.",
  addCondition: "Adicionar filtro",
  addConditionGroup: "Adicionar grupo",
  addToGroup: "Adicionar filtro ao grupo",
  removeGroup: "Remover grupo",
  wrapInGroup: "Agrupar",
  ungroup: "Desagrupar",
  moveToTopLevel: "Mover para o topo",
  moveToGroup: (position) => `Mover para o grupo ${position}`,
  reorder: "Reordenar",
  reorderHint: "Pressione Alt + Seta para cima ou para baixo para reordenar",
  groupAll: "Todas as condições abaixo",
  groupAny: "Qualquer condição abaixo",
  groupPlaceholder: "Arraste filtros aqui",
  rowLabel: (condition, depth) => `${condition}, nível ${depth}`,
  groupLabel: (description, depth) => `${description}, nível ${depth}`,
  groupAnnouncement: (added) => (added ? "Grupo adicionado" : "Grupo removido"),
  reorderAnnouncement: (label, position, total) =>
    `${label} movido para posição ${position} de ${total}`,
  moveAnnouncement: (label, destination, position, total) =>
    `${label} movido para ${destination}, posição ${position} de ${total}`,
  clearAll: "Limpar tudo",
  groupMenu: "Opções do grupo",
  searchFields: "Buscar filtro...",
  searchOperators: "Buscar operador...",
  searchOptions: "Buscar opção...",
  back: "Voltar",
  clear: "Limpar",
  apply: "Aplicar",
  discard: "Cancelar",
  empty: "Nenhum resultado encontrado.",
  loading: "Carregando...",
  loadingMore: "Carregando mais...",
  loadMore: "Carregar mais",
  error: "Não foi possível carregar",
  retry: "Tentar novamente",
  where: "Onde",
  and: "E",
  or: "Ou",
  combinator: "Alterar operador lógico",
  combinatorLabel: (word) => `${word}, alterar operador lógico`,
  duplicate: "Duplicar",
  negate: "Inverter",
  convertToAdvanced: "Editor avançado",
  remove: "Limpar filtros",
  chipMenu: (fieldLabel) => `Opções do filtro ${fieldLabel}`,
  filtersLabel: "Filtros",
  filterLabel: (condition) => condition,
  readOnly: "Somente leitura.",
  pathSeparator: " · ",
  valuePlaceholder: "Digite o valor...",
  selectPlaceholder: "Selecionar...",
  noValue: "sem valor",
  selectCondition: "Selecionar condição",
  incomplete: "filtro incompleto",
  branchAffordance: "abre lista",
  exclusiveHint: "não pode ser combinado com outras opções",
  exclusiveAnnouncement: (label, cleared) =>
    cleared === 1
      ? `${label} selecionado. 1 outra seleção limpa.`
      : `${label} selecionado. ${cleared} outras seleções limpas.`,
  itemCount: (count) => `${count} itens`,
  fieldsLabel: "Filtros",
  resultsAnnouncement: (count) =>
    count === 1 ? "1 resultado" : `${count} resultados`,
  actionsLabel: "Ações",
  stepAnnouncement: (step, label) => {
    if (step === "field") return `Escolha um campo. ${label}`;
    if (step === "operator") return `Escolha uma condição para ${label}`;
    return `Informe um valor para ${label}`;
  },
  countAnnouncement: (count) =>
    count === 1 ? "1 filtro aplicado" : `${count} filtros aplicados`,
  valueCount: (count) => `${count} selecionados`,
  valueDetail: (summary, values) => `${summary}: ${values.join(", ")}`,
  valueRange: (from, to) => (to ? `${from} · ${to}` : `A partir de ${from}`),
  rangeFrom: (fieldLabel) => `${fieldLabel} de`,
  rangeTo: (fieldLabel) => `${fieldLabel} até`,
  rangeSeparator: "até",
  negated: (operatorLabel) => `não ${operatorLabel}`,
  issueOperator: "Escolha uma condição",
  issueValue: "Informe um valor",
  issueRange: "Informe início e fim do período",
  issueRangeOrder: "A data final não pode ser anterior à inicial",
  issueEmptyGroup: "Este grupo não possui condições",
  issueSummary: (count) =>
    count === 1 ? "1 filtro precisa de atenção" : `${count} filtros precisam de atenção`,
};

export const HEADER_FILTER_OPERATOR_LABELS: FilterOperatorLabels = {
  contains: "contém",
  not_contains: "não contém",
  starts_with: "começa com",
  ends_with: "termina com",
  is: "é",
  is_not: "não é",
  is_any_of: "é qualquer um de",
  is_none_of: "não é nenhum de",
  has_any_of: "inclui",
  has_all_of: "inclui todos",
  has_none_of: "não inclui",
  eq: "é igual a",
  neq: "é diferente de",
  gt: "maior que",
  gte: "maior ou igual a",
  lt: "menor que",
  lte: "menor ou igual a",
  between: "entre",
  not_between: "fora de",
  is_before: "antes de",
  is_after: "depois de",
  is_on_or_before: "até",
  is_on_or_after: "a partir de",
  empty: "está vazio",
  not_empty: "não está vazio",
};

export const SINGLE_IS_OPERATOR: FilterOperator[] = [
  { value: "is", label: "é", arity: "one" },
];

export const MULTI_ANY_OF_OPERATOR: FilterOperator[] = [
  { value: "is_any_of", label: "é", arity: "many" },
];

export const DATE_BETWEEN_OPERATOR: FilterOperator[] = [
  { value: "between", label: "entre", arity: "one" },
];

export const BOOLEAN_IS_OPERATOR: FilterOperator[] = [
  { value: "is", label: "é", arity: "one" },
];
