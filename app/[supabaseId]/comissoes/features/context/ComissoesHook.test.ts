import { describe, expect, it, mock } from "bun:test";

mock.module("@/app/context/TeamContext", () => ({ useTeamContext: () => ({ activeTeamId: "team-1" }) }));

const { matchesCommissionFilters } = await import("./ComissoesHook");
const { DEFAULT_COMMISSION_FILTERS } = await import("./ComissoesTypes");
type Entry = import("./ComissoesTypes").CommissionEntry;

function entry(overrides: Partial<Entry> = {}): Entry {
  return {
    id: "e1",
    leadFinalizedId: null,
    clientName: "Padaria São João",
    operadora: "Amil",
    sdr: { id: "sdr-1", name: "Ana" },
    closer: { id: "closer-1", name: "Caio" },
    origin: null,
    production: null,
    saleAmount: 1000,
    commissionPercent: 200,
    startDate: "2026-11-01",
    isAdvanced: false,
    advanceFeePercent: null,
    notes: null,
    createdAt: "2026-11-01T00:00:00.000Z",
    summary: { gross: 2000, advanceFee: 0, net: 2000, received: 1000, pending: 1000, overdueCount: 1, isSettled: false },
    installments: [],
    ...overrides,
  };
}

describe("matchesCommissionFilters", () => {
  it("busca o cliente sem acento e sem caixa", () => {
    expect(matchesCommissionFilters(entry(), { ...DEFAULT_COMMISSION_FILTERS, search: "sao joao" })).toBe(true);
    expect(matchesCommissionFilters(entry(), { ...DEFAULT_COMMISSION_FILTERS, search: "mercado" })).toBe(false);
  });

  it("filtra por operadora, SDR e closer", () => {
    expect(matchesCommissionFilters(entry(), { ...DEFAULT_COMMISSION_FILTERS, operadora: "Bradesco" })).toBe(false);
    expect(matchesCommissionFilters(entry(), { ...DEFAULT_COMMISSION_FILTERS, sdrId: "sdr-1" })).toBe(true);
    expect(matchesCommissionFilters(entry({ sdr: null }), { ...DEFAULT_COMMISSION_FILTERS, sdrId: "sdr-1" })).toBe(false);
    expect(matchesCommissionFilters(entry(), { ...DEFAULT_COMMISSION_FILTERS, closerId: "outro" })).toBe(false);
  });

  it("filtra pela situação das parcelas", () => {
    const settled = entry({ summary: { ...entry().summary, pending: 0, overdueCount: 0, isSettled: true } });
    expect(matchesCommissionFilters(entry(), { ...DEFAULT_COMMISSION_FILTERS, status: "overdue" })).toBe(true);
    expect(matchesCommissionFilters(settled, { ...DEFAULT_COMMISSION_FILTERS, status: "open" })).toBe(false);
    expect(matchesCommissionFilters(settled, { ...DEFAULT_COMMISSION_FILTERS, status: "settled" })).toBe(true);
    expect(matchesCommissionFilters(entry({ isAdvanced: true }), { ...DEFAULT_COMMISSION_FILTERS, status: "advanced" })).toBe(true);
  });
});
