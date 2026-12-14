import { describe, expect, test } from "bun:test";
import { DEFAULT_CRM_FILTERS, type CrmFiltersState } from "@/app/[supabaseId]/crm/features/context/CrmTypes";
import { DEFAULT_CARTEIRA_FILTERS, type CarteiraFiltersState } from "@/app/[supabaseId]/carteira/features/context/CarteiraTypes";
import { DEFAULT_PERFORMANCE_FILTERS, type PerformanceFiltersState } from "@/app/[supabaseId]/performance/features/context/PerformanceTypes";
import { DEFAULT_LEAD_TRANSFERS_FILTERS, type LeadTransfersFiltersState } from "@/app/[supabaseId]/lead-transfers/features/context/LeadTransfersTypes";
import type { LeadCustomFieldDefinitionDTO } from "@/lib/leadCustomFields/types";
import {
  crmStateToFilterQuery,
  filterQueryToCrmState,
} from "./crmFilterAdapter";
import {
  calendarStateToFilterQuery,
  DEFAULT_CALENDAR_FILTERS,
  filterQueryToCalendarState,
  isCalendarFiltersChanged,
} from "./calendarFilterAdapter";
import {
  carteiraStateToFilterQuery,
  filterQueryToCarteiraState,
} from "./carteiraFilterAdapter";
import {
  filterQueryToMeetingsHeldState,
  filterQueryToPerformanceState,
  meetingsHeldStateToFilterQuery,
  performanceStateToFilterQuery,
} from "./performanceFilterAdapter";
import {
  filterQueryToLeadTransfersState,
  leadTransfersStateToFilterQuery,
} from "./leadTransfersFilterAdapter";
import {
  campanhasStateToFilterQuery,
  campaignLogsStateToFilterQuery,
  filterQueryToCampanhasState,
  filterQueryToCampaignLogsStatuses,
} from "./campanhasFilterAdapter";

const SAMPLE_CUSTOM_FIELDS: LeadCustomFieldDefinitionDTO[] = [
  {
    id: "cf-text",
    teamId: "team-1",
    key: "cidade",
    label: "Cidade",
    type: "text",
    options: [],
    isRequired: false,
    displayOrder: 0,
    isActive: true,
    showOnPublicForm: false,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  },
  {
    id: "cf-multi",
    teamId: "team-1",
    key: "interesses",
    label: "Interesses",
    type: "multi_select",
    options: [
      { value: "odonto", label: "Odonto" },
      { value: "saude", label: "Saúde" },
    ],
    isRequired: false,
    displayOrder: 1,
    isActive: true,
    showOnPublicForm: false,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  },
  {
    id: "cf-num",
    teamId: "team-1",
    key: "vidas",
    label: "Vidas",
    type: "number",
    options: [],
    isRequired: false,
    displayOrder: 2,
    isActive: true,
    showOnPublicForm: false,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  },
  {
    id: "cf-bool",
    teamId: "team-1",
    key: "tem_cnpj",
    label: "Tem CNPJ",
    type: "boolean",
    options: [],
    isRequired: false,
    displayOrder: 3,
    isActive: true,
    showOnPublicForm: false,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  },
];

describe("header-filters adapters", () => {
  test("CRM roundtrip preserves standard filters, flags, origin and custom fields", () => {
    const initial: CrmFiltersState = {
      ...DEFAULT_CRM_FILTERS,
      query: "Maria",
      statusFilter: ["new_opportunity", "scheduled"],
      assignedUsers: ["sdr-1"],
      closerFilter: ["closer-1", "closer-2"],
      periodStart: "2026-10-01",
      periodEnd: "2026-10-15",
      scheduledPeriodStart: "2026-10-20",
      scheduledPeriodEnd: "2026-10-25",
      updatedPeriodStart: "2026-10-26",
      updatedPeriodEnd: "2026-10-28",
      onlyMeetingsHeld: true,
      onlyTransfer: true,
      originFilter: "transfer",
      onlyDraft: true,
      onlyNeedsReschedule: false,
      customFieldFilters: [
        { id: "1", definitionId: "cf-text", operator: "contains", value: "São Paulo" },
        { id: "2", definitionId: "cf-multi", operator: "contains", value: ["odonto"] },
        { id: "3", definitionId: "cf-bool", operator: "eq", value: true },
        { id: "4", definitionId: "cf-num", operator: "eq", value: 12 },
      ],
      customFieldSort: { definitionId: "cf-num", direction: "desc" },
    };

    const query = crmStateToFilterQuery(initial, SAMPLE_CUSTOM_FIELDS);
    const restored = filterQueryToCrmState(query, initial, SAMPLE_CUSTOM_FIELDS);

    expect(restored.query).toBe("Maria");
    expect(restored.statusFilter).toEqual(["new_opportunity", "scheduled"]);
    expect(restored.originFilter).toBe("transfer");
    expect(restored.onlyTransfer).toBe(true);
    expect(restored.assignedUsers).toEqual(["sdr-1"]);
    expect(restored.closerFilter).toEqual(["closer-1", "closer-2"]);
    expect(restored.periodStart).toBe("2026-10-01");
    expect(restored.periodEnd).toBe("2026-10-15");
    expect(restored.scheduledPeriodStart).toBe("2026-10-20");
    expect(restored.scheduledPeriodEnd).toBe("2026-10-25");
    expect(restored.updatedPeriodStart).toBe("2026-10-26");
    expect(restored.updatedPeriodEnd).toBe("2026-10-28");
    expect(restored.onlyMeetingsHeld).toBe(true);
    expect(restored.onlyDraft).toBe(true);
    expect(restored.onlyNeedsReschedule).toBe(false);
    // Enforce MAX_CUSTOM_FIELD_FILTERS = 3
    expect(restored.customFieldFilters).toHaveLength(3);
    expect(restored.customFieldFilters[0]).toMatchObject({
      definitionId: "cf-text",
      operator: "contains",
      value: "São Paulo",
    });
    expect(restored.customFieldFilters[1]).toMatchObject({
      definitionId: "cf-multi",
      operator: "contains",
      value: ["odonto"],
    });
    expect(restored.customFieldFilters[2]).toMatchObject({
      definitionId: "cf-bool",
      operator: "eq",
      value: true,
    });
    expect(restored.customFieldSort).toEqual({ definitionId: "cf-num", direction: "desc" });
  });

  test("Calendar roundtrip keeps default sourceFilter out of chips and restores default when emptied", () => {
    const emptyQuery = calendarStateToFilterQuery(DEFAULT_CALENDAR_FILTERS);
    expect(emptyQuery.rules).toHaveLength(0);
    expect(isCalendarFiltersChanged(DEFAULT_CALENDAR_FILTERS, "")).toBe(false);

    const narrowed = {
      closerFilter: ["c-1"],
      sourceFilter: ["meetings" as const],
      priorityFilter: ["urgent" as const],
      meetingStatusFilter: ["scheduled" as const, "overdue" as const],
    };
    const narrowedQuery = calendarStateToFilterQuery(narrowed);
    expect(narrowedQuery.rules).toHaveLength(4);
    expect(filterQueryToCalendarState(narrowedQuery)).toEqual(narrowed);
    expect(isCalendarFiltersChanged(narrowed, "")).toBe(true);

    const resetState = filterQueryToCalendarState(emptyQuery);
    expect(resetState.sourceFilter).toEqual(["meetings", "tasks"]);
  });

  test("Carteira roundtrip preserves search, documentSearch and resets page to 1", () => {
    const initial: CarteiraFiltersState = {
      ...DEFAULT_CARTEIRA_FILTERS,
      search: "Empresa X",
      documentSearch: "",
      portfolioStatuses: ["active", "pending"],
      sources: ["crm"],
      sdrIds: ["s1"],
      closerIds: ["c1"],
      operadoras: ["Unimed"],
      contractDateStart: "2026-01-01",
      contractDateEnd: "2026-01-31",
      dueDateStart: "2027-01-01",
      dueDateEnd: "",
      page: 4,
      pageSize: 50,
    };

    const query = carteiraStateToFilterQuery(initial);
    const restored = filterQueryToCarteiraState(query, initial);

    expect(restored).toEqual({ ...initial, page: 1 });
  });

  test("Performance and MeetingsHeld roundtrip handle single-select SDR/Closer and period", () => {
    const perf: PerformanceFiltersState = {
      ...DEFAULT_PERFORMANCE_FILTERS,
      preset: "15d",
      startDate: "2026-09-01",
      endDate: "2026-09-10",
      sdrId: "sdr-1",
      closerId: "closer-2",
      page: 3,
    };

    const perfQuery = performanceStateToFilterQuery(perf);
    expect(filterQueryToPerformanceState(perfQuery, perf)).toEqual({
      ...perf,
      page: 1,
    });

    const mhQuery = meetingsHeldStateToFilterQuery({ sdrId: "s-1", closerId: "c-2" });
    expect(filterQueryToMeetingsHeldState(mhQuery)).toEqual({
      sdrId: "s-1",
      closerId: "c-2",
    });
  });

  test("LeadTransfers roundtrip handles all 9 filter dimensions and resets page to 1", () => {
    const transfers: LeadTransfersFiltersState = {
      ...DEFAULT_LEAD_TRANSFERS_FILTERS,
      search: "joao",
      transferStatuses: ["pending"],
      multiskillOnly: true,
      toTeamIds: ["team-2"],
      transferredByProfileIds: ["user-1"],
      sdrProfileIds: ["sdr-1"],
      closerProfileIds: ["closer-1"],
      transferDateFrom: "2026-10-01",
      transferDateTo: "2026-10-05",
      preScheduledDateFrom: "2026-10-06",
      preScheduledDateTo: "",
      scheduledDateFrom: "2026-10-10",
      scheduledDateTo: "2026-10-12",
      page: 2,
    };

    const query = leadTransfersStateToFilterQuery(transfers);
    const restored = filterQueryToLeadTransfersState(query, transfers);

    expect(restored).toEqual({ ...transfers, page: 1 });
  });

  test("Campanhas and CampaignLogs roundtrip handle status and date range", () => {
    const camp = {
      statusFilter: ["draft", "sent"],
      dateFrom: "2026-08-01",
      dateTo: "2026-08-31",
    };
    const campQuery = campanhasStateToFilterQuery(camp);
    expect(filterQueryToCampanhasState(campQuery)).toEqual(camp);

    const logsQuery = campaignLogsStateToFilterQuery(["delivered", "opened"]);
    expect(filterQueryToCampaignLogsStatuses(logsQuery)).toEqual([
      "delivered",
      "opened",
    ]);
  });
});
