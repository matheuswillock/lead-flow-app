"use client";

import { useCallback, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { Calendar, UserCheck, Users } from "lucide-react";
import type { FilterField, FilterQuery } from "@/components/reui/filters/filters-types";
import { useTeamContext } from "@/app/context/TeamContext";
import { useUser } from "@/app/context/UserContext";
import { isManagerLikeRole } from "@/lib/roles";
import { useTeamClosers, useTeamSdrs } from "@/hooks/useTeamMembersByFunction";
import { LeadsFilterPresetsSheet } from "@/app/[supabaseId]/components/leads-filters/LeadsFilterPresetsSheet";
import { HeaderFiltersBar } from "@/app/[supabaseId]/components/header-filters/HeaderFiltersBar";
import {
  DATE_BETWEEN_OPERATOR,
  SINGLE_IS_OPERATOR,
} from "@/app/[supabaseId]/components/header-filters/filterPtBrLocale";
import {
  buildMemberFilterOptions,
  dateRangeValueText,
  renderDateRangeValue,
  renderMemberSelectionValue,
} from "@/app/[supabaseId]/components/header-filters/filterOptionRenderers";
import { useSyncedFilterQuery } from "@/app/[supabaseId]/components/header-filters/useSyncedFilterQuery";
import { extractActivePathKeys } from "@/app/[supabaseId]/components/header-filters/adapters/adapterHelpers";
import {
  filterQueryToPerformanceState,
  performanceStateToFilterQuery,
} from "@/app/[supabaseId]/components/header-filters/adapters/performanceFilterAdapter";
import { usePerformanceContext } from "../../context/PerformanceContext";
import {
  DEFAULT_PERFORMANCE_FILTERS,
  isPerformanceFiltersChanged,
  type PerformanceFiltersState,
  type PerformancePreset,
} from "../../context/PerformanceTypes";
import { PresetButton } from "./PresetButton";

const PERIOD_PRESETS: PerformancePreset[] = ["1d", "7d", "15d", "1m", "3m"];

const normalizePresetFilters = (raw: unknown): PerformanceFiltersState => {
  if (!raw || typeof raw !== "object") return DEFAULT_PERFORMANCE_FILTERS;
  const data = raw as Partial<PerformanceFiltersState>;
  return { ...DEFAULT_PERFORMANCE_FILTERS, ...data };
};

const normalizeFiltersForComparison = (
  f: PerformanceFiltersState
): PerformanceFiltersState => ({
  ...DEFAULT_PERFORMANCE_FILTERS,
  ...f,
  sdrId: f.sdrId ?? "",
  closerId: f.closerId ?? "",
  startDate: f.startDate ?? "",
  endDate: f.endDate ?? "",
  search: "",
});

const serializePerformanceFilters = (f: PerformanceFiltersState) =>
  JSON.stringify(normalizeFiltersForComparison(f));

const areFiltersEqual = (
  a: PerformanceFiltersState,
  b: PerformanceFiltersState
) => serializePerformanceFilters(a) === serializePerformanceFilters(b);

export function PerfFiltersBar() {
  const { filters, setFilter, setPreset, setDateRange, clearFilters } =
    usePerformanceContext();

  const params = useParams();
  const supabaseId = params.supabaseId as string | undefined;
  const { activeTeamId, activeRole, isTeamMaster } = useTeamContext();
  const { user } = useUser();
  const isManager = isManagerLikeRole(activeRole ?? undefined);

  const canFilterByMember =
    isTeamMaster || (activeRole !== null && isManagerLikeRole(activeRole));

  const { members: sdrMembers } = useTeamSdrs(supabaseId, activeTeamId);
  const { members: closerMembers } = useTeamClosers(supabaseId, activeTeamId);

  const [presetSnapshots, setPresetSnapshots] = useState<
    PerformanceFiltersState[]
  >([]);

  const lastPresetStorageKey = useMemo(() => {
    if (!supabaseId || !activeTeamId) return null;
    return `performance:last-used-preset:${supabaseId}:${activeTeamId}`;
  }, [supabaseId, activeTeamId]);

  const memberNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const member of [...sdrMembers, ...closerMembers]) {
      map.set(member.id, member.name || member.email);
    }
    return map;
  }, [closerMembers, sdrMembers]);

  const sdrOptions = useMemo(
    () =>
      buildMemberFilterOptions(
        sdrMembers.map((m) => ({ id: m.id, name: m.name, email: m.email }))
      ),
    [sdrMembers]
  );

  const closerOptions = useMemo(
    () =>
      buildMemberFilterOptions(
        closerMembers.map((m) => ({ id: m.id, name: m.name, email: m.email }))
      ),
    [closerMembers]
  );

  const applyPerformanceFilters = useCallback(
    (normalized: PerformanceFiltersState) => {
      if (normalized.preset !== filters.preset) {
        setFilter("preset", normalized.preset);
      }
      if (normalized.sdrId !== filters.sdrId) {
        setFilter("sdrId", normalized.sdrId);
      }
      if (normalized.closerId !== filters.closerId) {
        setFilter("closerId", normalized.closerId);
      }
      if (
        normalized.startDate !== filters.startDate ||
        normalized.endDate !== filters.endDate
      ) {
        setDateRange(normalized.startDate, normalized.endDate);
      }
    },
    [
      filters.closerId,
      filters.endDate,
      filters.preset,
      filters.sdrId,
      filters.startDate,
      setDateRange,
      setFilter,
    ]
  );

  const fromQuery = useCallback(
    (nextQuery: FilterQuery, currentState: PerformanceFiltersState) =>
      filterQueryToPerformanceState(nextQuery, currentState),
    []
  );

  const { query: filterQuery, handleQueryChange } = useSyncedFilterQuery({
    state: filters,
    toQuery: performanceStateToFilterQuery,
    fromQuery,
    serializeState: serializePerformanceFilters,
    onStateChange: applyPerformanceFilters,
  });

  const activePathKeys = useMemo(
    () => extractActivePathKeys(filterQuery),
    [filterQuery]
  );

  const fields = useMemo<FilterField[]>(() => {
    const nextFields: FilterField[] = [
      {
        id: "period",
        label: "Período customizado",
        icon: <Calendar className="size-3.5" />,
        operators: DATE_BETWEEN_OPERATOR,
        defaultOperator: "between",
        editor: "date-range",
        renderValue: renderDateRangeValue as FilterField["renderValue"],
        valueText: dateRangeValueText as FilterField["valueText"],
        disabled: activePathKeys.has("period"),
        data: { allowFutureDates: false, allowDuplicate: false },
      },
    ];

    if (canFilterByMember && sdrOptions.length > 0) {
      nextFields.push({
        id: "sdrId",
        label: "SDR",
        type: "select",
        icon: <Users className="size-3.5" />,
        options: sdrOptions,
        operators: SINGLE_IS_OPERATOR,
        defaultOperator: "is",
        renderValue: renderMemberSelectionValue as FilterField["renderValue"],
        disabled: activePathKeys.has("sdrId"),
        data: { allowDuplicate: false },
      });
    }

    if (canFilterByMember && closerOptions.length > 0) {
      nextFields.push({
        id: "closerId",
        label: "Closer",
        type: "select",
        icon: <UserCheck className="size-3.5" />,
        options: closerOptions,
        operators: SINGLE_IS_OPERATOR,
        defaultOperator: "is",
        renderValue: renderMemberSelectionValue as FilterField["renderValue"],
        disabled: activePathKeys.has("closerId"),
        data: { allowDuplicate: false },
      });
    }

    return nextFields;
  }, [activePathKeys, canFilterByMember, closerOptions, sdrOptions]);

  const isFiltered = isPerformanceFiltersChanged(filters);

  const isPresetInUse = useMemo(
    () => presetSnapshots.some((snapshot) => areFiltersEqual(snapshot, filters)),
    [filters, presetSnapshots]
  );

  const presetDescriptionLabel = (q: PerformanceFiltersState): string => {
    const parts: string[] = [];
    if (q.preset && q.preset !== "7d") parts.push(`Período: ${q.preset}`);
    if (q.sdrId) parts.push("SDR filtrado");
    if (q.closerId) parts.push("Closer filtrado");
    if (q.startDate)
      parts.push(`De: ${q.startDate}${q.endDate ? ` até ${q.endDate}` : ""}`);
    return parts.length === 0 ? "Sem filtros aplicados" : parts.join(" • ");
  };

  return (
    <HeaderFiltersBar
      leadingSlot={
        <div className="flex items-center gap-1.5 rounded-lg border border-border bg-card/50 p-1">
          {PERIOD_PRESETS.map((p) => (
            <PresetButton
              key={p}
              label={p}
              active={filters.preset === p && !filters.startDate}
              onClick={() => setPreset(p)}
            />
          ))}
        </div>
      }
      filters={{
        fields,
        query: filterQuery,
        onQueryChange: handleQueryChange,
      }}
      trailingSlot={
        <LeadsFilterPresetsSheet
          scope="performance"
          supabaseId={supabaseId}
          profileId={user?.id}
          teamId={activeTeamId}
          isManager={isManager}
          currentFilters={filters}
          isPresetActive={isPresetInUse}
          lastPresetStorageKey={lastPresetStorageKey}
          normalizePresetFilters={normalizePresetFilters}
          areFiltersEqual={areFiltersEqual}
          presetDescriptionLabel={presetDescriptionLabel}
          onApplyFilters={applyPerformanceFilters}
          getCreatorName={(id) => memberNameById.get(id)}
          onPresetsChange={(items) =>
            setPresetSnapshots(
              items.map((item) => normalizePresetFilters(item.queryJson))
            )
          }
        />
      }
      hasActiveFilters={isFiltered}
      onClearAll={clearFilters}
    />
  );
}
