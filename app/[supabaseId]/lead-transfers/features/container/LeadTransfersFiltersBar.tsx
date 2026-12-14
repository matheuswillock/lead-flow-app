"use client";

import { useCallback, useMemo } from "react";
import { useParams } from "next/navigation";
import {
  ArrowLeftRight,
  Calendar,
  CalendarClock,
  Layers,
  Send,
  Tag,
  UserCheck,
  Users,
} from "lucide-react";
import type { FilterField, FilterQuery } from "@/components/reui/filters/filters-types";
import { HeaderFiltersBar } from "@/app/[supabaseId]/components/header-filters/HeaderFiltersBar";
import {
  BOOLEAN_IS_OPERATOR,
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
  filterQueryToLeadTransfersState,
  leadTransfersStateToFilterQuery,
} from "@/app/[supabaseId]/components/header-filters/adapters/leadTransfersFilterAdapter";
import { useOperationalAccess } from "@/app/context/OperationalAccessContext";
import { useTeamContext } from "@/app/context/TeamContext";
import { useTeamClosers, useTeamSdrs } from "@/hooks/useTeamMembersByFunction";
import { useLeadTransfersContext } from "../context/LeadTransfersContext";
import {
  isLeadTransfersFiltersChanged,
  type LeadTransfersFiltersState,
} from "../context/LeadTransfersTypes";

const TRANSFER_STATUS_ITEMS = [
  { value: "pending", label: "Pendente", tone: "warning" as const },
  { value: "completed", label: "Concluída", tone: "success" as const },
];

const serializeLeadTransfersFilters = (filters: LeadTransfersFiltersState) =>
  JSON.stringify({
    ...filters,
    transferStatuses: [...filters.transferStatuses].sort(),
    toTeamIds: [...filters.toTeamIds].sort(),
    transferredByProfileIds: [...filters.transferredByProfileIds].sort(),
    sdrProfileIds: [...filters.sdrProfileIds].sort(),
    closerProfileIds: [...filters.closerProfileIds].sort(),
    page: 1,
  });

export function LeadTransfersFiltersBar() {
  const params = useParams();
  const supabaseId = params.supabaseId as string | undefined;
  const { activeTeamId } = useTeamContext();
  const { access: operationalAccess } = useOperationalAccess();
  const { data, filters, setFilter, setDateRange, clearFilters } =
    useLeadTransfersContext();
  const { members: sdrMembers } = useTeamSdrs(supabaseId, activeTeamId);
  const { members: closerMembers } = useTeamClosers(supabaseId, activeTeamId);

  const showMultiskillFilter = operationalAccess.multiskillExternalTransfer;

  const applyTransfersState = useCallback(
    (next: LeadTransfersFiltersState) => {
      if (
        JSON.stringify(next.transferStatuses) !==
        JSON.stringify(filters.transferStatuses)
      ) {
        setFilter("transferStatuses", next.transferStatuses);
      }
      if (next.multiskillOnly !== filters.multiskillOnly) {
        setFilter("multiskillOnly", next.multiskillOnly);
      }
      if (
        JSON.stringify(next.sdrProfileIds) !==
        JSON.stringify(filters.sdrProfileIds)
      ) {
        setFilter("sdrProfileIds", next.sdrProfileIds);
      }
      if (
        JSON.stringify(next.closerProfileIds) !==
        JSON.stringify(filters.closerProfileIds)
      ) {
        setFilter("closerProfileIds", next.closerProfileIds);
      }
      if (JSON.stringify(next.toTeamIds) !== JSON.stringify(filters.toTeamIds)) {
        setFilter("toTeamIds", next.toTeamIds);
      }
      if (
        JSON.stringify(next.transferredByProfileIds) !==
        JSON.stringify(filters.transferredByProfileIds)
      ) {
        setFilter("transferredByProfileIds", next.transferredByProfileIds);
      }
      if (
        next.transferDateFrom !== filters.transferDateFrom ||
        next.transferDateTo !== filters.transferDateTo
      ) {
        setDateRange("transferDate", next.transferDateFrom, next.transferDateTo);
      }
      if (
        next.preScheduledDateFrom !== filters.preScheduledDateFrom ||
        next.preScheduledDateTo !== filters.preScheduledDateTo
      ) {
        setDateRange(
          "preScheduledDate",
          next.preScheduledDateFrom,
          next.preScheduledDateTo
        );
      }
      if (
        next.scheduledDateFrom !== filters.scheduledDateFrom ||
        next.scheduledDateTo !== filters.scheduledDateTo
      ) {
        setDateRange(
          "scheduledDate",
          next.scheduledDateFrom,
          next.scheduledDateTo
        );
      }
    },
    [filters, setDateRange, setFilter]
  );

  const fromQuery = useCallback(
    (nextQuery: FilterQuery, currentState: LeadTransfersFiltersState) =>
      filterQueryToLeadTransfersState(nextQuery, currentState),
    []
  );

  const { query: filterQuery, handleQueryChange } = useSyncedFilterQuery({
    state: filters,
    toQuery: leadTransfersStateToFilterQuery,
    fromQuery,
    serializeState: serializeLeadTransfersFilters,
    onStateChange: applyTransfersState,
  });

  const activePathKeys = useMemo(
    () => extractActivePathKeys(filterQuery),
    [filterQuery]
  );

  const transferStatusOptions = useMemo(
    () => buildSemanticBadgeOptions(TRANSFER_STATUS_ITEMS),
    []
  );

  const destinationOptions = useMemo(
    () =>
      (data?.facets.destinationTeams ?? []).map((team) => ({
        value: team.id,
        label: team.name,
      })),
    [data?.facets.destinationTeams]
  );

  const transferredByOptions = useMemo(
    () =>
      buildMemberFilterOptions(
        (data?.facets.transferredBy ?? []).map((member) => ({
          id: member.id,
          name: member.fullName,
          email: member.email,
        }))
      ),
    [data?.facets.transferredBy]
  );

  const sdrOptions = useMemo(
    () =>
      buildMemberFilterOptions(
        sdrMembers.map((member) => ({
          id: member.id,
          name: member.name,
          email: member.email,
        }))
      ),
    [sdrMembers]
  );

  const closerOptions = useMemo(
    () =>
      buildMemberFilterOptions(
        closerMembers.map((member) => ({
          id: member.id,
          name: member.name,
          email: member.email,
        }))
      ),
    [closerMembers]
  );

  const fields = useMemo<FilterField[]>(() => {
    const nextFields: FilterField[] = [
      {
        id: "transferStatuses",
        label: "Transferência",
        type: "multiselect",
        icon: <Tag className="size-3.5" />,
        options: transferStatusOptions,
        operators: MULTI_ANY_OF_OPERATOR,
        defaultOperator: "is_any_of",
        renderValue: renderSemanticSelectionValue as FilterField["renderValue"],
        disabled: activePathKeys.has("transferStatuses"),
        data: { allowDuplicate: false },
      },
    ];

    if (showMultiskillFilter) {
      nextFields.push({
        id: "multiskillOnly",
        label: "MultiSkill",
        type: "boolean",
        icon: <Layers className="size-3.5" />,
        operators: BOOLEAN_IS_OPERATOR,
        defaultOperator: "is",
        disabled: activePathKeys.has("multiskillOnly"),
        data: { allowDuplicate: false },
      });
    }

    if (sdrOptions.length > 0) {
      nextFields.push({
        id: "sdrProfileIds",
        label: "SDR",
        type: "multiselect",
        icon: <Users className="size-3.5" />,
        options: sdrOptions,
        operators: MULTI_ANY_OF_OPERATOR,
        defaultOperator: "is_any_of",
        renderValue: renderMemberSelectionValue as FilterField["renderValue"],
        disabled: activePathKeys.has("sdrProfileIds"),
        data: { allowDuplicate: false },
      });
    }

    if (closerOptions.length > 0) {
      nextFields.push({
        id: "closerProfileIds",
        label: "Closer",
        type: "multiselect",
        icon: <UserCheck className="size-3.5" />,
        options: closerOptions,
        operators: MULTI_ANY_OF_OPERATOR,
        defaultOperator: "is_any_of",
        renderValue: renderMemberSelectionValue as FilterField["renderValue"],
        disabled: activePathKeys.has("closerProfileIds"),
        data: { allowDuplicate: false },
      });
    }

    if (destinationOptions.length > 0) {
      nextFields.push({
        id: "toTeamIds",
        label: "Time destino",
        type: "multiselect",
        icon: <Send className="size-3.5" />,
        options: destinationOptions,
        operators: MULTI_ANY_OF_OPERATOR,
        defaultOperator: "is_any_of",
        disabled: activePathKeys.has("toTeamIds"),
        data: { allowDuplicate: false },
      });
    }

    if (transferredByOptions.length > 0) {
      nextFields.push({
        id: "transferredByProfileIds",
        label: "Transferido por",
        type: "multiselect",
        icon: <ArrowLeftRight className="size-3.5" />,
        options: transferredByOptions,
        operators: MULTI_ANY_OF_OPERATOR,
        defaultOperator: "is_any_of",
        renderValue: renderMemberSelectionValue as FilterField["renderValue"],
        disabled: activePathKeys.has("transferredByProfileIds"),
        data: { allowDuplicate: false },
      });
    }

    nextFields.push(
      {
        id: "transferDate",
        label: "Data da transferência",
        icon: <Calendar className="size-3.5" />,
        operators: DATE_BETWEEN_OPERATOR,
        defaultOperator: "between",
        editor: "date-range",
        renderValue: renderDateRangeValue as FilterField["renderValue"],
        valueText: dateRangeValueText as FilterField["valueText"],
        disabled: activePathKeys.has("transferDate"),
        data: { allowFutureDates: true, allowDuplicate: false },
      },
      {
        id: "preScheduledDate",
        label: "Pré-agendamento",
        icon: <CalendarClock className="size-3.5" />,
        operators: DATE_BETWEEN_OPERATOR,
        defaultOperator: "between",
        editor: "date-range",
        renderValue: renderDateRangeValue as FilterField["renderValue"],
        valueText: dateRangeValueText as FilterField["valueText"],
        disabled: activePathKeys.has("preScheduledDate"),
        data: { allowFutureDates: true, allowDuplicate: false },
      },
      {
        id: "scheduledDate",
        label: "Data de agendamento",
        icon: <CalendarClock className="size-3.5" />,
        operators: DATE_BETWEEN_OPERATOR,
        defaultOperator: "between",
        editor: "date-range",
        renderValue: renderDateRangeValue as FilterField["renderValue"],
        valueText: dateRangeValueText as FilterField["valueText"],
        disabled: activePathKeys.has("scheduledDate"),
        data: { allowFutureDates: true, allowDuplicate: false },
      }
    );

    return nextFields;
  }, [
    activePathKeys,
    closerOptions,
    destinationOptions,
    sdrOptions,
    showMultiskillFilter,
    transferStatusOptions,
    transferredByOptions,
  ]);

  const isFiltered = isLeadTransfersFiltersChanged(filters);

  return (
    <HeaderFiltersBar
      search={{
        value: filters.search,
        onChange: (value) => setFilter("search", value),
        placeholder: "Filtrar por nome, e-mail ou telefone...",
        className: "w-full sm:w-80",
      }}
      filters={{
        fields,
        query: filterQuery,
        onQueryChange: handleQueryChange,
      }}
      hasActiveFilters={isFiltered}
      onClearAll={clearFilters}
    />
  );
}
