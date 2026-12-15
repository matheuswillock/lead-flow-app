"use client";

import { useCallback, useMemo } from "react";
import { useParams } from "next/navigation";
import { UserCheck, Users } from "lucide-react";
import type { FilterField, FilterQuery } from "@/components/reui/filters/filters-types";
import { HeaderFiltersBar } from "@/app/[supabaseId]/components/header-filters/HeaderFiltersBar";
import { SINGLE_IS_OPERATOR } from "@/app/[supabaseId]/components/header-filters/filterPtBrLocale";
import {
  buildMemberFilterOptions,
  renderMemberSelectionValue,
} from "@/app/[supabaseId]/components/header-filters/filterOptionRenderers";
import { useSyncedFilterQuery } from "@/app/[supabaseId]/components/header-filters/useSyncedFilterQuery";
import { extractActivePathKeys } from "@/app/[supabaseId]/components/header-filters/adapters/adapterHelpers";
import {
  filterQueryToMeetingsHeldState,
  meetingsHeldStateToFilterQuery,
} from "@/app/[supabaseId]/components/header-filters/adapters/performanceFilterAdapter";
import { useTeamContext } from "@/app/context/TeamContext";
import { useTeamClosers, useTeamSdrs } from "@/hooks/useTeamMembersByFunction";
import { useMeetingsHeldContext } from "../../context/MeetingsHeldContext";

export function MeetingsHeldFiltersBar() {
  const params = useParams();
  const supabaseId = params.supabaseId as string | undefined;
  const { activeTeamId } = useTeamContext();
  const { filters, setFilter } = useMeetingsHeldContext();

  const { members: sdrMembers } = useTeamSdrs(supabaseId, activeTeamId);
  const { members: closerMembers } = useTeamClosers(supabaseId, activeTeamId);

  const memberFilterState = useMemo(
    () => ({ sdrId: filters.sdrId, closerId: filters.closerId }),
    [filters.closerId, filters.sdrId]
  );

  const serializeMemberFilters = useCallback(
    (s: { sdrId: string; closerId: string }) => JSON.stringify(s),
    []
  );

  const handleMemberFiltersChange = useCallback(
    (next: { sdrId: string; closerId: string }) => {
      if (next.sdrId !== filters.sdrId) setFilter("sdrId", next.sdrId);
      if (next.closerId !== filters.closerId) setFilter("closerId", next.closerId);
    },
    [filters.closerId, filters.sdrId, setFilter]
  );

  const { query: filterQuery, handleQueryChange } = useSyncedFilterQuery({
    state: memberFilterState,
    toQuery: meetingsHeldStateToFilterQuery,
    fromQuery: (nextQuery: FilterQuery) => filterQueryToMeetingsHeldState(nextQuery),
    serializeState: serializeMemberFilters,
    onStateChange: handleMemberFiltersChange,
  });

  const activePathKeys = useMemo(
    () => extractActivePathKeys(filterQuery),
    [filterQuery]
  );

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

  const fields = useMemo<FilterField[]>(() => {
    const nextFields: FilterField[] = [];
    if (sdrOptions.length > 0) {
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
    if (closerOptions.length > 0) {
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
  }, [activePathKeys, closerOptions, sdrOptions]);

  const hasActiveFilters = Boolean(filters.sdrId || filters.closerId);

  const handleClear = useCallback(() => {
    if (filters.sdrId) setFilter("sdrId", "");
    if (filters.closerId) setFilter("closerId", "");
  }, [filters.closerId, filters.sdrId, setFilter]);

  return (
    <HeaderFiltersBar
      filters={{
        fields,
        query: filterQuery,
        onQueryChange: handleQueryChange,
      }}
      hasActiveFilters={hasActiveFilters}
      onClearAll={handleClear}
    />
  );
}
