"use client";

import { useCallback, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import {
  Calendar,
  CalendarClock,
  CheckCircle2,
  Compass,
  Flag,
  SlidersHorizontal,
  Tag,
  UserCheck,
  Users,
} from "lucide-react";
import type { FilterField, FilterQuery } from "@/components/reui/filters/filters-types";
import { useTeamContext } from "@/app/context/TeamContext";
import { useUser } from "@/app/context/UserContext";
import { isManagerLikeRole } from "@/lib/roles";
import { useTeamClosers, useTeamSdrs } from "@/hooks/useTeamMembersByFunction";
import { DraftsFilterChip } from "@/app/[supabaseId]/components/leads-filters/DraftsFilterChip";
import { useActiveLeadCustomFieldDefinitions } from "@/hooks/useActiveLeadCustomFieldDefinitions";
import { MAX_CUSTOM_FIELD_FILTERS } from "@/lib/leadCustomFields/customFieldQuery";
import {
  LEAD_ORIGIN_FILTER_OPTIONS,
  leadOriginFilterLabel,
  resolveLeadOriginFilter,
} from "@/lib/leads/origin-filter";
import { LeadsFilterPresetsSheet } from "@/app/[supabaseId]/components/leads-filters/LeadsFilterPresetsSheet";
import { sortCustomFieldFiltersForComparison } from "@/app/[supabaseId]/components/leads-filters/customFieldFilterTypes";
import { HeaderFiltersBar } from "@/app/[supabaseId]/components/header-filters/HeaderFiltersBar";
import { SingleDateFilterEditor } from "@/app/[supabaseId]/components/header-filters/SingleDateFilterEditor";
import {
  BOOLEAN_IS_OPERATOR,
  DATE_BETWEEN_OPERATOR,
  MULTI_ANY_OF_OPERATOR,
  SINGLE_IS_OPERATOR,
} from "@/app/[supabaseId]/components/header-filters/filterPtBrLocale";
import {
  buildMemberFilterOptions,
  buildStageFilterOptions,
  dateRangeValueText,
  renderDateRangeValue,
  renderLeadStatusValue,
  renderMemberSelectionValue,
} from "@/app/[supabaseId]/components/header-filters/filterOptionRenderers";
import { CrmSortControl } from "@/app/[supabaseId]/components/header-filters/CrmSortControl";
import { useSyncedFilterQuery } from "@/app/[supabaseId]/components/header-filters/useSyncedFilterQuery";
import { extractActivePathKeys } from "@/app/[supabaseId]/components/header-filters/adapters/adapterHelpers";
import {
  CRM_CUSTOM_FIELD_OPERATORS_BY_TYPE,
  crmStateToFilterQuery,
  filterQueryToCrmState,
} from "@/app/[supabaseId]/components/header-filters/adapters/crmFilterAdapter";
import useCrmContext from "../context/CrmHook";
import {
  DEFAULT_CRM_FILTERS,
  isCrmFiltersEmpty,
  type CrmFiltersState,
} from "../context/CrmTypes";

const STATUS_OPTIONS = [
  { value: "new_opportunity", label: "Nova oportunidade" },
  { value: "scheduled", label: "Agendado" },
  { value: "no_show", label: "No Show" },
  { value: "pricingRequest", label: "Cotação" },
  { value: "future_sale", label: "Venda Futura" },
  { value: "offerNegotiation", label: "Negociação" },
  { value: "pending_documents", label: "Documentos pendentes" },
  { value: "offerSubmission", label: "Proposta" },
  { value: "dps_agreement", label: "DPS | Contrato" },
  { value: "invoicePayment", label: "Boleto" },
  { value: "disqualified", label: "Desqualificado" },
  { value: "opportunityLost", label: "Perdido" },
  { value: "operator_denied", label: "Negado operadora" },
  { value: "contract_finalized", label: "Negócio fechado" },
];

type CrmFilterPreset = {
  id: string;
  name: string;
  description: string | null;
  queryJson: CrmFiltersState;
  visibility: "private" | "team";
  createdBy: string;
  lastUsedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export const normalizeCrmPresetFilters = (raw: unknown): CrmFiltersState => {
  if (!raw || typeof raw !== "object") return DEFAULT_CRM_FILTERS;
  const data = raw as Partial<CrmFiltersState>;
  const originFilter = resolveLeadOriginFilter(
    data.originFilter,
    data.onlyTransfer === true
  );
  return {
    ...DEFAULT_CRM_FILTERS,
    ...data,
    statusFilter: Array.isArray(data.statusFilter) ? data.statusFilter : [],
    assignedUsers: Array.isArray(data.assignedUsers) ? data.assignedUsers : [],
    closerFilter: Array.isArray(data.closerFilter) ? data.closerFilter : [],
    onlyTransfer: originFilter === "transfer",
    originFilter,
    customFieldFilters: Array.isArray(data.customFieldFilters)
      ? data.customFieldFilters
      : [],
    customFieldSort:
      data.customFieldSort && typeof data.customFieldSort === "object"
        ? data.customFieldSort
        : null,
  };
};

const normalizeFiltersForComparison = (filters: CrmFiltersState): CrmFiltersState => {
  const originFilter = resolveLeadOriginFilter(
    filters.originFilter,
    filters.onlyTransfer
  );
  return {
    ...DEFAULT_CRM_FILTERS,
    ...filters,
    query: filters.query.trim(),
    statusFilter: [...filters.statusFilter].sort(),
    assignedUsers: [...filters.assignedUsers].sort(),
    closerFilter: [...filters.closerFilter].sort(),
    periodStart: filters.periodStart || "",
    periodEnd: filters.periodEnd || "",
    scheduledPeriodStart: filters.scheduledPeriodStart || "",
    scheduledPeriodEnd: filters.scheduledPeriodEnd || "",
    updatedPeriodStart: filters.updatedPeriodStart || "",
    updatedPeriodEnd: filters.updatedPeriodEnd || "",
    onlyMeetingsHeld: filters.onlyMeetingsHeld === true,
    onlyTransfer: originFilter === "transfer",
    originFilter,
    onlyDraft: filters.onlyDraft === true,
    onlyNeedsReschedule: filters.onlyNeedsReschedule === true,
    customFieldFilters: sortCustomFieldFiltersForComparison(
      filters.customFieldFilters
    ) as CrmFiltersState["customFieldFilters"],
    customFieldSort: filters.customFieldSort ?? null,
  };
};

const serializeCrmComparison = (filters: CrmFiltersState) =>
  JSON.stringify(normalizeFiltersForComparison(filters));

const areCrmFiltersEqual = (left: CrmFiltersState, right: CrmFiltersState) =>
  serializeCrmComparison(left) === serializeCrmComparison(right);

export function CrmFiltersBar() {
  const { crmFilters, setCrmFilters, setCrmFilter, clearCrmFilters, draftCount } =
    useCrmContext();

  const params = useParams();
  const supabaseId = params.supabaseId as string | undefined;
  const { activeTeamId, activeRole } = useTeamContext();
  const { user } = useUser();
  const isManager = isManagerLikeRole(activeRole ?? undefined);
  const { members: sdrMembers } = useTeamSdrs(supabaseId, activeTeamId);
  const { members: closerMembers } = useTeamClosers(supabaseId, activeTeamId);
  const { definitions: customFieldDefinitions } =
    useActiveLeadCustomFieldDefinitions(supabaseId, activeTeamId);

  const memberNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const member of [...sdrMembers, ...closerMembers]) {
      map.set(member.id, member.name || member.email);
    }
    return map;
  }, [closerMembers, sdrMembers]);

  const lastPresetStorageKey = useMemo(() => {
    if (!supabaseId || !activeTeamId) return null;
    return `crm:last-used-preset:${supabaseId}:${activeTeamId}`;
  }, [supabaseId, activeTeamId]);

  const [presets, setPresets] = useState<CrmFilterPreset[]>([]);

  const toQuery = useCallback(
    (state: CrmFiltersState) => crmStateToFilterQuery(state, customFieldDefinitions),
    [customFieldDefinitions]
  );

  const fromQuery = useCallback(
    (nextQuery: FilterQuery, currentState: CrmFiltersState) =>
      filterQueryToCrmState(nextQuery, currentState, customFieldDefinitions),
    [customFieldDefinitions]
  );

  const { query: filterQuery, handleQueryChange } = useSyncedFilterQuery({
    state: crmFilters,
    toQuery,
    fromQuery,
    serializeState: serializeCrmComparison,
    onStateChange: setCrmFilters,
  });

  const activePathKeys = useMemo(
    () => extractActivePathKeys(filterQuery),
    [filterQuery]
  );

  const atCustomFieldLimit =
    crmFilters.customFieldFilters.length >= MAX_CUSTOM_FIELD_FILTERS;

  const statusFilterOptions = useMemo(
    () => buildStageFilterOptions(STATUS_OPTIONS),
    []
  );

  const sdrOptions = useMemo(
    () =>
      buildMemberFilterOptions(
        sdrMembers.map((sdr) => ({
          id: sdr.id,
          name: sdr.name,
          email: sdr.email,
        }))
      ),
    [sdrMembers]
  );

  const closerOptions = useMemo(
    () =>
      buildMemberFilterOptions(
        closerMembers.map((closer) => ({
          id: closer.id,
          name: closer.name,
          email: closer.email,
        }))
      ),
    [closerMembers]
  );

  const originOptions = useMemo(
    () =>
      LEAD_ORIGIN_FILTER_OPTIONS.map((opt) => ({
        value: opt.value,
        label: opt.label,
      })),
    []
  );

  const fields = useMemo<FilterField[]>(() => {
    const baseFields: FilterField[] = [
      {
        id: "status",
        label: "Status",
        type: "multiselect",
        icon: <Tag className="size-3.5" />,
        options: statusFilterOptions,
        operators: MULTI_ANY_OF_OPERATOR,
        defaultOperator: "is_any_of",
        renderValue: renderLeadStatusValue as FilterField["renderValue"],
        disabled: activePathKeys.has("status"),
        data: { allowDuplicate: false },
      },
      {
        id: "origin",
        label: "Origem",
        type: "select",
        icon: <Compass className="size-3.5" />,
        options: originOptions,
        operators: SINGLE_IS_OPERATOR,
        defaultOperator: "is",
        disabled: activePathKeys.has("origin"),
        data: { allowDuplicate: false },
      },
    ];

    if (sdrOptions.length > 0) {
      baseFields.push({
        id: "assignedUsers",
        label: "Responsável",
        type: "multiselect",
        icon: <Users className="size-3.5" />,
        options: sdrOptions,
        operators: MULTI_ANY_OF_OPERATOR,
        defaultOperator: "is_any_of",
        renderValue: renderMemberSelectionValue as FilterField["renderValue"],
        disabled: activePathKeys.has("assignedUsers"),
        data: { allowDuplicate: false },
      });
    }

    if (closerOptions.length > 0) {
      baseFields.push({
        id: "closerFilter",
        label: "Closer",
        type: "multiselect",
        icon: <UserCheck className="size-3.5" />,
        options: closerOptions,
        operators: MULTI_ANY_OF_OPERATOR,
        defaultOperator: "is_any_of",
        renderValue: renderMemberSelectionValue as FilterField["renderValue"],
        disabled: activePathKeys.has("closerFilter"),
        data: { allowDuplicate: false },
      });
    }

    baseFields.push(
      {
        id: "createdPeriod",
        label: "Data de criação",
        icon: <Calendar className="size-3.5" />,
        operators: DATE_BETWEEN_OPERATOR,
        defaultOperator: "between",
        editor: "date-range",
        renderValue: renderDateRangeValue as FilterField["renderValue"],
        valueText: dateRangeValueText as FilterField["valueText"],
        disabled: activePathKeys.has("createdPeriod"),
        data: { allowFutureDates: false, allowDuplicate: false },
      },
      {
        id: "scheduledPeriod",
        label: "Data de agendamento",
        icon: <CalendarClock className="size-3.5" />,
        operators: DATE_BETWEEN_OPERATOR,
        defaultOperator: "between",
        editor: "date-range",
        renderValue: renderDateRangeValue as FilterField["renderValue"],
        valueText: dateRangeValueText as FilterField["valueText"],
        disabled: activePathKeys.has("scheduledPeriod"),
        data: { allowFutureDates: true, allowDuplicate: false },
      },
      {
        id: "updatedPeriod",
        label: "Última atualização",
        icon: <CalendarClock className="size-3.5" />,
        operators: DATE_BETWEEN_OPERATOR,
        defaultOperator: "between",
        editor: "date-range",
        renderValue: renderDateRangeValue as FilterField["renderValue"],
        valueText: dateRangeValueText as FilterField["valueText"],
        disabled: activePathKeys.has("updatedPeriod"),
        data: { allowFutureDates: false, allowDuplicate: false },
      },
      {
        id: "flags",
        label: "Sinalizadores",
        icon: <Flag className="size-3.5" />,
        fields: [
          {
            id: "onlyMeetingsHeld",
            label: "Reuniões realizadas",
            type: "boolean",
            icon: <CheckCircle2 className="size-3.5" />,
            operators: BOOLEAN_IS_OPERATOR,
            defaultOperator: "is",
            disabled: activePathKeys.has("flags.onlyMeetingsHeld"),
            data: { allowDuplicate: false },
          },
          {
            id: "onlyDraft",
            label: "Somente rascunhos",
            type: "boolean",
            operators: BOOLEAN_IS_OPERATOR,
            defaultOperator: "is",
            disabled: activePathKeys.has("flags.onlyDraft"),
            data: { allowDuplicate: false },
          },
          {
            id: "onlyNeedsReschedule",
            label: "Precisa remarcar",
            type: "boolean",
            operators: BOOLEAN_IS_OPERATOR,
            defaultOperator: "is",
            disabled: activePathKeys.has("flags.onlyNeedsReschedule"),
            data: { allowDuplicate: false },
          },
        ],
      }
    );

    if (customFieldDefinitions.length > 0) {
      baseFields.push({
        id: "customFields",
        label: "Campos personalizados",
        icon: <SlidersHorizontal className="size-3.5" />,
        fields: customFieldDefinitions.map((def) => {
          const isOptionType = def.type === "select" || def.type === "multi_select";
          const fieldType = isOptionType
            ? "select"
            : def.type === "boolean"
              ? "boolean"
              : def.type === "number"
                ? "number"
                : "text";

          return {
            id: def.id,
            label: def.label,
            type: fieldType,
            operators: CRM_CUSTOM_FIELD_OPERATORS_BY_TYPE[def.type],
            defaultOperator: "eq",
            ...(isOptionType
              ? {
                  options: (def.options ?? []).map((opt) => ({
                    value: opt.value,
                    label: opt.label,
                  })),
                }
              : {}),
            ...(def.type === "date" ? { editor: SingleDateFilterEditor } : {}),
            disabled:
              atCustomFieldLimit ||
              activePathKeys.has(`customFields.${def.id}`),
            data: { allowDuplicate: false },
          };
        }),
      });
    }

    return baseFields;
  }, [
    activePathKeys,
    atCustomFieldLimit,
    closerOptions,
    customFieldDefinitions,
    originOptions,
    sdrOptions,
    statusFilterOptions,
  ]);

  const isFiltered = !isCrmFiltersEmpty(crmFilters);
  const isPresetInUse = useMemo(
    () =>
      presets.some((preset) =>
        areCrmFiltersEqual(normalizeCrmPresetFilters(preset.queryJson), crmFilters)
      ),
    [crmFilters, presets]
  );

  const presetDescriptionLabel = (queryJson: CrmFiltersState) => {
    const parts: string[] = [];
    if (queryJson.query?.trim()) parts.push(`Busca: "${queryJson.query.trim()}"`);
    if (queryJson.statusFilter.length)
      parts.push(`Status: ${queryJson.statusFilter.join(", ")}`);
    if (queryJson.assignedUsers.length)
      parts.push(`Responsáveis: ${queryJson.assignedUsers.length}`);
    if (queryJson.closerFilter.length)
      parts.push(`Closers: ${queryJson.closerFilter.length}`);
    if (queryJson.periodStart) {
      parts.push(
        `Período: ${queryJson.periodStart}${queryJson.periodEnd ? ` até ${queryJson.periodEnd}` : ""}`
      );
    }
    if (queryJson.scheduledPeriodStart) {
      parts.push(
        `Agendamento: ${queryJson.scheduledPeriodStart}${queryJson.scheduledPeriodEnd ? ` até ${queryJson.scheduledPeriodEnd}` : ""}`
      );
    }
    if (queryJson.updatedPeriodStart) {
      parts.push(
        `Última atualização: ${queryJson.updatedPeriodStart}${queryJson.updatedPeriodEnd ? ` até ${queryJson.updatedPeriodEnd}` : ""}`
      );
    }
    if (queryJson.onlyMeetingsHeld) parts.push("Reuniões realizadas");
    const originLabel = leadOriginFilterLabel(queryJson.originFilter);
    if (originLabel) parts.push(`Origem: ${originLabel}`);
    else if (queryJson.onlyTransfer) parts.push("Transferência");
    if (queryJson.onlyDraft) parts.push("Rascunhos");
    if (queryJson.onlyNeedsReschedule) parts.push("Precisa remarcar");
    if (queryJson.customFieldFilters.length) {
      parts.push(`Campos personalizados: ${queryJson.customFieldFilters.length}`);
    }
    if (queryJson.customFieldSort) {
      parts.push(
        `Ordenado por campo personalizado (${queryJson.customFieldSort.direction})`
      );
    }
    if (parts.length === 0) return "Sem filtros aplicados";
    return parts.join(" • ");
  };

  return (
    <HeaderFiltersBar
      search={{
        value: crmFilters.query,
        onChange: (value) => setCrmFilter("query", value),
        placeholder: "Filtrar por nome...",
        className: "w-full sm:w-56 lg:w-64",
      }}
      leadingSlot={
        <DraftsFilterChip
          active={crmFilters.onlyDraft}
          count={draftCount}
          onToggle={(value) => setCrmFilter("onlyDraft", value)}
        />
      }
      filters={{
        fields,
        query: filterQuery,
        onQueryChange: handleQueryChange,
      }}
      trailingSlot={
        <div className="flex items-center gap-2">
          <CrmSortControl
            definitions={customFieldDefinitions}
            sort={crmFilters.customFieldSort}
            onSortChange={(sort) => setCrmFilter("customFieldSort", sort)}
          />
          <LeadsFilterPresetsSheet
            scope="crm"
            supabaseId={supabaseId}
            profileId={user?.id}
            teamId={activeTeamId}
            isManager={isManager}
            currentFilters={crmFilters}
            isPresetActive={isPresetInUse}
            lastPresetStorageKey={lastPresetStorageKey}
            normalizePresetFilters={normalizeCrmPresetFilters}
            areFiltersEqual={areCrmFiltersEqual}
            presetDescriptionLabel={presetDescriptionLabel}
            onApplyFilters={setCrmFilters}
            getCreatorName={(id) => memberNameById.get(id)}
            onPresetsChange={setPresets}
          />
        </div>
      }
      hasActiveFilters={isFiltered}
      onClearAll={clearCrmFilters}
    />
  );
}
