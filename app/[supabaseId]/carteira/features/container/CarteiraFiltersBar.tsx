"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "next/navigation";
import {
  Building2,
  Calendar,
  CalendarClock,
  Compass,
  Tag,
  UserCheck,
  Users,
} from "lucide-react";
import type { FilterField, FilterQuery } from "@/components/reui/filters/filters-types";
import { LeadsFilterPresetsSheet } from "@/app/[supabaseId]/components/leads-filters/LeadsFilterPresetsSheet";
import { HeaderFiltersBar } from "@/app/[supabaseId]/components/header-filters/HeaderFiltersBar";
import {
  DATE_BETWEEN_OPERATOR,
  MULTI_ANY_OF_OPERATOR,
} from "@/app/[supabaseId]/components/header-filters/filterPtBrLocale";
import {
  buildMemberFilterOptions,
  buildSemanticBadgeOptions,
  dateRangeValueText,
  renderDateRangeValue,
  renderMemberSelectionValue,
  renderSemanticSelectionValue,
} from "@/app/[supabaseId]/components/header-filters/filterOptionRenderers";
import { useSyncedFilterQuery } from "@/app/[supabaseId]/components/header-filters/useSyncedFilterQuery";
import { extractActivePathKeys } from "@/app/[supabaseId]/components/header-filters/adapters/adapterHelpers";
import {
  carteiraStateToFilterQuery,
  filterQueryToCarteiraState,
} from "@/app/[supabaseId]/components/header-filters/adapters/carteiraFilterAdapter";
import { useTeamContext } from "@/app/context/TeamContext";
import { useUser } from "@/app/context/UserContext";
import { isManagerLikeRole } from "@/lib/roles";
import { useTeamClosers, useTeamSdrs } from "@/hooks/useTeamMembersByFunction";
import { useCarteiraContext } from "../context/CarteiraContext";
import {
  DEFAULT_CARTEIRA_FILTERS,
  isCarteiraFiltersChanged,
  type CarteiraFiltersState,
} from "../context/CarteiraTypes";
import { splitUnifiedSearch } from "../utils/unifiedSearch";

const STATUS_ITEMS = [
  { value: "active", label: "Ativo", tone: "success" as const },
  { value: "pending", label: "Pendente", tone: "warning" as const },
  { value: "canceled", label: "Cancelado", tone: "danger" as const },
];

const SOURCE_OPTIONS = [
  { value: "crm", label: "CRM" },
  { value: "manual", label: "Manual" },
  { value: "brokerage_transfer", label: "Transferência de corretagem" },
];

const normalizePresetFilters = (raw: unknown): CarteiraFiltersState => {
  if (!raw || typeof raw !== "object") return DEFAULT_CARTEIRA_FILTERS;
  const data = raw as Partial<CarteiraFiltersState>;
  return {
    ...DEFAULT_CARTEIRA_FILTERS,
    ...data,
    search: typeof data.search === "string" ? data.search : "",
    portfolioStatuses: Array.isArray(data.portfolioStatuses)
      ? data.portfolioStatuses
      : [],
    sources: Array.isArray(data.sources) ? data.sources : [],
    sdrIds: Array.isArray(data.sdrIds) ? data.sdrIds : [],
    closerIds: Array.isArray(data.closerIds) ? data.closerIds : [],
    operadoras: Array.isArray(data.operadoras) ? data.operadoras : [],
    contractDateStart:
      typeof data.contractDateStart === "string" ? data.contractDateStart : "",
    contractDateEnd:
      typeof data.contractDateEnd === "string" ? data.contractDateEnd : "",
    dueDateStart: typeof data.dueDateStart === "string" ? data.dueDateStart : "",
    dueDateEnd: typeof data.dueDateEnd === "string" ? data.dueDateEnd : "",
    documentSearch:
      typeof data.documentSearch === "string" ? data.documentSearch : "",
    page: 1,
    pageSize: DEFAULT_CARTEIRA_FILTERS.pageSize,
  };
};

const normalizeFiltersForComparison = (
  filters: CarteiraFiltersState
): CarteiraFiltersState => ({
  ...DEFAULT_CARTEIRA_FILTERS,
  ...filters,
  search: filters.search.trim(),
  documentSearch: filters.documentSearch.trim(),
  portfolioStatuses: [...filters.portfolioStatuses].sort(),
  sources: [...filters.sources].sort(),
  sdrIds: [...filters.sdrIds].sort(),
  closerIds: [...filters.closerIds].sort(),
  operadoras: [...filters.operadoras].sort(),
  page: 1,
  pageSize: DEFAULT_CARTEIRA_FILTERS.pageSize,
});

const serializeCarteiraFilters = (filters: CarteiraFiltersState) =>
  JSON.stringify(normalizeFiltersForComparison(filters));

const areCarteiraFiltersEqual = (
  left: CarteiraFiltersState,
  right: CarteiraFiltersState
) => serializeCarteiraFilters(left) === serializeCarteiraFilters(right);

export function CarteiraFiltersBar() {
  const params = useParams();
  const supabaseId = params.supabaseId as string;
  const { activeTeamId, activeRole } = useTeamContext();
  const { user } = useUser();
  const isManager = isManagerLikeRole(activeRole ?? undefined);
  const {
    filters,
    setFilters,
    clearFilters,
    availableOperadoras,
  } = useCarteiraContext();

  const { members: sdrs } = useTeamSdrs(supabaseId, activeTeamId);
  const { members: closers } = useTeamClosers(supabaseId, activeTeamId);

  const unifiedSearchDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(
    null
  );
  const filtersRef = useRef(filters);
  filtersRef.current = filters;

  const [searchInput, setSearchInput] = useState(
    () => filters.search || filters.documentSearch
  );
  const [presetSnapshots, setPresetSnapshots] = useState<CarteiraFiltersState[]>([]);

  const externalSearchTerm = filters.search || filters.documentSearch;
  useEffect(() => {
    setSearchInput(externalSearchTerm);
  }, [externalSearchTerm]);

  const presetsStorageKey = useMemo(() => {
    if (!supabaseId || !activeTeamId) return null;
    return `carteira:filter-presets:${supabaseId}:${activeTeamId}`;
  }, [supabaseId, activeTeamId]);

  const lastPresetStorageKey = useMemo(() => {
    if (!supabaseId || !activeTeamId) return null;
    return `carteira:last-used-preset:${supabaseId}:${activeTeamId}`;
  }, [supabaseId, activeTeamId]);

  const memberNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const member of [...sdrs, ...closers]) {
      map.set(member.id, member.name || member.email);
    }
    return map;
  }, [closers, sdrs]);

  const handleUnifiedSearchChange = useCallback(
    (value: string) => {
      setSearchInput(value);
      if (unifiedSearchDebounceRef.current) {
        clearTimeout(unifiedSearchDebounceRef.current);
      }
      if (!value.trim()) {
        setFilters({
          ...filtersRef.current,
          search: "",
          documentSearch: "",
          page: 1,
        });
        return;
      }
      unifiedSearchDebounceRef.current = setTimeout(() => {
        const { search, documentSearch } = splitUnifiedSearch(value);
        setFilters({
          ...filtersRef.current,
          search,
          documentSearch,
          page: 1,
        });
      }, 300);
    },
    [setFilters]
  );

  useEffect(() => {
    return () => {
      if (unifiedSearchDebounceRef.current) {
        clearTimeout(unifiedSearchDebounceRef.current);
      }
    };
  }, []);

  const fromQuery = useCallback(
    (nextQuery: FilterQuery, currentState: CarteiraFiltersState) =>
      filterQueryToCarteiraState(nextQuery, currentState),
    []
  );

  const { query: filterQuery, handleQueryChange } = useSyncedFilterQuery({
    state: filters,
    toQuery: carteiraStateToFilterQuery,
    fromQuery,
    serializeState: serializeCarteiraFilters,
    onStateChange: setFilters,
  });

  const activePathKeys = useMemo(
    () => extractActivePathKeys(filterQuery),
    [filterQuery]
  );

  const statusOptions = useMemo(
    () => buildSemanticBadgeOptions(STATUS_ITEMS),
    []
  );

  const sdrOptions = useMemo(
    () =>
      buildMemberFilterOptions(
        sdrs.map((s) => ({ id: s.id, name: s.name, email: s.email }))
      ),
    [sdrs]
  );

  const closerOptions = useMemo(
    () =>
      buildMemberFilterOptions(
        closers.map((c) => ({ id: c.id, name: c.name, email: c.email }))
      ),
    [closers]
  );

  const operadoraOptions = useMemo(
    () => availableOperadoras.map((op) => ({ value: op, label: op })),
    [availableOperadoras]
  );

  const fields = useMemo<FilterField[]>(() => {
    const nextFields: FilterField[] = [
      {
        id: "portfolioStatuses",
        label: "Status",
        type: "multiselect",
        icon: <Tag className="size-3.5" />,
        options: statusOptions,
        operators: MULTI_ANY_OF_OPERATOR,
        defaultOperator: "is_any_of",
        renderValue: renderSemanticSelectionValue as FilterField["renderValue"],
        disabled: activePathKeys.has("portfolioStatuses"),
        data: { allowDuplicate: false },
      },
      {
        id: "sources",
        label: "Origem",
        type: "multiselect",
        icon: <Compass className="size-3.5" />,
        options: SOURCE_OPTIONS,
        operators: MULTI_ANY_OF_OPERATOR,
        defaultOperator: "is_any_of",
        disabled: activePathKeys.has("sources"),
        data: { allowDuplicate: false },
      },
    ];

    if (sdrOptions.length > 0) {
      nextFields.push({
        id: "sdrIds",
        label: "SDRs",
        type: "multiselect",
        icon: <Users className="size-3.5" />,
        options: sdrOptions,
        operators: MULTI_ANY_OF_OPERATOR,
        defaultOperator: "is_any_of",
        renderValue: renderMemberSelectionValue as FilterField["renderValue"],
        disabled: activePathKeys.has("sdrIds"),
        data: { allowDuplicate: false },
      });
    }

    if (closerOptions.length > 0) {
      nextFields.push({
        id: "closerIds",
        label: "Closers",
        type: "multiselect",
        icon: <UserCheck className="size-3.5" />,
        options: closerOptions,
        operators: MULTI_ANY_OF_OPERATOR,
        defaultOperator: "is_any_of",
        renderValue: renderMemberSelectionValue as FilterField["renderValue"],
        disabled: activePathKeys.has("closerIds"),
        data: { allowDuplicate: false },
      });
    }

    if (operadoraOptions.length > 0) {
      nextFields.push({
        id: "operadoras",
        label: "Operadora",
        type: "multiselect",
        icon: <Building2 className="size-3.5" />,
        options: operadoraOptions,
        operators: MULTI_ANY_OF_OPERATOR,
        defaultOperator: "is_any_of",
        disabled: activePathKeys.has("operadoras"),
        data: { allowDuplicate: false },
      });
    }

    nextFields.push(
      {
        id: "contractDate",
        label: "Data de contrato",
        icon: <Calendar className="size-3.5" />,
        operators: DATE_BETWEEN_OPERATOR,
        defaultOperator: "between",
        editor: "date-range",
        renderValue: renderDateRangeValue as FilterField["renderValue"],
        valueText: dateRangeValueText as FilterField["valueText"],
        disabled: activePathKeys.has("contractDate"),
        data: { allowFutureDates: false, allowDuplicate: false },
      },
      {
        id: "dueDate",
        label: "Vencimento",
        icon: <CalendarClock className="size-3.5" />,
        operators: DATE_BETWEEN_OPERATOR,
        defaultOperator: "between",
        editor: "date-range",
        renderValue: renderDateRangeValue as FilterField["renderValue"],
        valueText: dateRangeValueText as FilterField["valueText"],
        disabled: activePathKeys.has("dueDate"),
        data: { allowFutureDates: true, allowDuplicate: false },
      }
    );

    return nextFields;
  }, [
    activePathKeys,
    closerOptions,
    operadoraOptions,
    sdrOptions,
    statusOptions,
  ]);

  const showClear = isCarteiraFiltersChanged(filters) || searchInput.trim().length > 0;
  const isPresetInUse = useMemo(
    () =>
      presetSnapshots.some((snapshot) =>
        areCarteiraFiltersEqual(snapshot, filters)
      ),
    [filters, presetSnapshots]
  );

  const presetDescriptionLabel = (queryJson: CarteiraFiltersState) => {
    const parts: string[] = [];
    const searchTerm =
      queryJson.search?.trim() || queryJson.documentSearch?.trim();
    if (searchTerm) parts.push(`Busca: "${searchTerm}"`);
    if (queryJson.portfolioStatuses.length)
      parts.push(`Status: ${queryJson.portfolioStatuses.length}`);
    if (queryJson.sources.length) parts.push(`Origem: ${queryJson.sources.length}`);
    if (queryJson.sdrIds.length) parts.push(`SDRs: ${queryJson.sdrIds.length}`);
    if (queryJson.closerIds.length)
      parts.push(`Closers: ${queryJson.closerIds.length}`);
    if (queryJson.contractDateStart) {
      parts.push(
        `Contrato: ${queryJson.contractDateStart}${queryJson.contractDateEnd ? ` até ${queryJson.contractDateEnd}` : ""}`
      );
    }
    if (queryJson.dueDateStart) {
      parts.push(
        `Vencimento: ${queryJson.dueDateStart}${queryJson.dueDateEnd ? ` até ${queryJson.dueDateEnd}` : ""}`
      );
    }
    return parts.length ? parts.join(" • ") : "Sem filtros aplicados";
  };

  const applyCarteiraFilters = (normalized: CarteiraFiltersState) => {
    setFilters({
      ...normalized,
      page: 1,
      pageSize: DEFAULT_CARTEIRA_FILTERS.pageSize,
    });
  };

  const handleClearAll = useCallback(() => {
    if (unifiedSearchDebounceRef.current) {
      clearTimeout(unifiedSearchDebounceRef.current);
    }
    setSearchInput("");
    clearFilters();
  }, [clearFilters]);

  return (
    <HeaderFiltersBar
      search={{
        value: searchInput,
        onChange: handleUnifiedSearchChange,
        placeholder: "Nome do cliente ou CPF / CNPJ / RG...",
        className: "w-full sm:w-72",
      }}
      filters={{
        fields,
        query: filterQuery,
        onQueryChange: handleQueryChange,
      }}
      trailingSlot={
        <LeadsFilterPresetsSheet
          scope="carteira"
          supabaseId={supabaseId}
          profileId={user?.id}
          teamId={activeTeamId}
          isManager={isManager}
          currentFilters={normalizeFiltersForComparison(filters)}
          isPresetActive={isPresetInUse}
          lastPresetStorageKey={lastPresetStorageKey}
          importFromLocalStorageKey={presetsStorageKey}
          normalizePresetFilters={normalizePresetFilters}
          areFiltersEqual={areCarteiraFiltersEqual}
          presetDescriptionLabel={presetDescriptionLabel}
          onApplyFilters={applyCarteiraFilters}
          getCreatorName={(id) => memberNameById.get(id)}
          onPresetsChange={(items) =>
            setPresetSnapshots(
              items.map((item) => normalizePresetFilters(item.queryJson))
            )
          }
        />
      }
      hasActiveFilters={showClear}
      onClearAll={handleClearAll}
    />
  );
}
