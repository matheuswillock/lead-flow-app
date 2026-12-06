import { describe, expect, it } from "bun:test";
import {
  addMonthsToKey,
  buildInstallmentPlan,
  buildMonthlySummary,
  calculateAdvanceAmounts,
  calculateGrossCommission,
  currentMonthKeyIn,
  currentYearIn,
  isRealCalendarDate,
  monthKeyFromIsoDate,
  resolveInstallmentState,
  splitCommissionPercent,
  summarizeCommission,
} from "./commissionSchedule";

describe("splitCommissionPercent", () => {
  it("divide cada 100% em uma parcela e deixa o resto na última", () => {
    expect(splitCommissionPercent(280)).toEqual([100, 100, 80]);
    expect(splitCommissionPercent(300)).toEqual([100, 100, 100]);
    expect(splitCommissionPercent(400)).toEqual([100, 100, 100, 100]);
    expect(splitCommissionPercent(65.5)).toEqual([65.5]);
    expect(splitCommissionPercent(0)).toEqual([]);
  });

  it("aceita percentual acima de 400% porque a corretora define o próprio teto", () => {
    expect(splitCommissionPercent(520)).toEqual([100, 100, 100, 100, 100, 20]);
  });
});

describe("addMonthsToKey", () => {
  it("vira o ano", () => {
    expect(addMonthsToKey("2026-11", 1)).toBe("2026-12");
    expect(addMonthsToKey("2026-12", 1)).toBe("2027-01");
    expect(addMonthsToKey("2026-11", 14)).toBe("2028-01");
  });

  it("recusa mês inválido", () => {
    expect(() => addMonthsToKey("2026-13", 1)).toThrow();
  });
});

describe("buildInstallmentPlan", () => {
  it("gera parcelas mensais a partir da vigência", () => {
    const plan = buildInstallmentPlan({ saleAmount: 1500, commissionPercent: 280, startMonthKey: "2026-11" });
    expect(plan).toEqual([
      { number: 1, percent: 100, amount: 1500, dueMonthKey: "2026-11" },
      { number: 2, percent: 100, amount: 1500, dueMonthKey: "2026-12" },
      { number: 3, percent: 80, amount: 1200, dueMonthKey: "2027-01" },
    ]);
  });

  it("fecha a soma das parcelas na comissão bruta mesmo com arredondamento", () => {
    const plan = buildInstallmentPlan({ saleAmount: 1234.57, commissionPercent: 233.33, startMonthKey: "2026-01" });
    const total = plan.reduce((sum, item) => sum + Math.round(item.amount * 100), 0) / 100;
    expect(total).toBe(calculateGrossCommission(1234.57, 233.33));
    expect(plan).toHaveLength(3);
  });

  it("não gera parcela sem valor ou sem percentual", () => {
    expect(buildInstallmentPlan({ saleAmount: 0, commissionPercent: 200, startMonthKey: "2026-01" })).toEqual([]);
    expect(buildInstallmentPlan({ saleAmount: 100, commissionPercent: 0, startMonthKey: "2026-01" })).toEqual([]);
  });
});

describe("resolveInstallmentState", () => {
  it("classifica pela data prevista e pelo recebimento", () => {
    expect(resolveInstallmentState({ status: "pending", dueMonthKey: "2026-10" }, "2026-12", false)).toBe("overdue");
    expect(resolveInstallmentState({ status: "pending", dueMonthKey: "2026-12" }, "2026-12", false)).toBe("due");
    expect(resolveInstallmentState({ status: "pending", dueMonthKey: "2027-01" }, "2026-12", false)).toBe("upcoming");
    expect(resolveInstallmentState({ status: "received", dueMonthKey: "2026-10" }, "2026-12", false)).toBe("received");
    expect(resolveInstallmentState({ status: "pending", dueMonthKey: "2027-03" }, "2026-12", true)).toBe("received");
  });
});

describe("summarizeCommission", () => {
  const installments = [
    { amount: 1000, status: "received" as const, dueMonthKey: "2026-10" },
    { amount: 1000, status: "pending" as const, dueMonthKey: "2026-11" },
    { amount: 500, status: "pending" as const, dueMonthKey: "2027-01" },
  ];

  it("soma recebido, pendente e atrasadas", () => {
    expect(summarizeCommission({ isAdvanced: false, advanceFeePercent: null, installments }, "2026-12")).toEqual({
      gross: 2500,
      advanceFee: 0,
      net: 2500,
      received: 1000,
      pending: 1500,
      overdueCount: 1,
      isSettled: false,
    });
  });

  it("na antecipação desconta a taxa e conta o líquido como recebido", () => {
    expect(summarizeCommission({ isAdvanced: true, advanceFeePercent: 12.5, installments }, "2026-12")).toEqual({
      gross: 2500,
      advanceFee: 312.5,
      net: 2187.5,
      received: 2187.5,
      pending: 0,
      overdueCount: 0,
      isSettled: true,
    });
  });

  it("calculateAdvanceAmounts bate com summarizeCommission em valores com centavos", () => {
    const gross = calculateGrossCommission(1234.57, 233.33);
    const plan = buildInstallmentPlan({ saleAmount: 1234.57, commissionPercent: 233.33, startMonthKey: "2026-01" });
    const summary = summarizeCommission(
      {
        isAdvanced: true,
        advanceFeePercent: 12.34,
        installments: plan.map((item) => ({ amount: item.amount, dueMonthKey: item.dueMonthKey, status: "pending" })),
      },
      "2026-12",
    );
    const preview = calculateAdvanceAmounts(gross, 12.34);
    expect(preview.feeAmount).toBe(summary.advanceFee);
    expect(preview.net).toBe(summary.net);
  });
});

describe("buildMonthlySummary", () => {
  it("agrupa por mês de vigência e calcula o percentual médio", () => {
    const rows = buildMonthlySummary(
      [
        {
          startMonthKey: "2026-03",
          commissionPercent: 280,
          isAdvanced: false,
          advanceFeePercent: null,
          installments: buildInstallmentPlan({ saleAmount: 1000, commissionPercent: 280, startMonthKey: "2026-03" }).map(
            (item) => ({ amount: item.amount, dueMonthKey: item.dueMonthKey, status: item.number === 1 ? "received" : "pending" }),
          ),
        },
        {
          startMonthKey: "2026-03",
          commissionPercent: 200,
          isAdvanced: false,
          advanceFeePercent: null,
          installments: buildInstallmentPlan({ saleAmount: 500, commissionPercent: 200, startMonthKey: "2026-03" }).map(
            (item) => ({ amount: item.amount, dueMonthKey: item.dueMonthKey, status: "pending" }),
          ),
        },
      ],
      2026,
      "2026-12",
    );

    expect(rows).toHaveLength(12);
    expect(rows[2]).toEqual({
      monthKey: "2026-03",
      salesCount: 2,
      gross: 3800,
      firstInstallment: 1500,
      received: 1000,
      pending: 2800,
      averagePercent: 240,
    });
    expect(rows[0].salesCount).toBe(0);
  });
});

describe("datas", () => {
  it("lê o mês de uma data ISO", () => {
    expect(monthKeyFromIsoDate("2026-12-01")).toBe("2026-12");
    expect(() => monthKeyFromIsoDate("12/2026")).toThrow();
  });

  it("usa o fuso para decidir o mês e o ano correntes", () => {
    const lateNightUtc = new Date("2026-12-01T02:00:00.000Z");
    expect(currentMonthKeyIn("America/Sao_Paulo", lateNightUtc)).toBe("2026-11");
    expect(currentMonthKeyIn("UTC", lateNightUtc)).toBe("2026-12");

    const newYearUtc = new Date("2027-01-01T02:00:00.000Z");
    expect(currentYearIn("America/Sao_Paulo", newYearUtc)).toBe(2026);
    expect(currentYearIn("UTC", newYearUtc)).toBe(2027);
  });

  it("valida data real de calendário", () => {
    expect(isRealCalendarDate("2026-11-10")).toBe(true);
    expect(isRealCalendarDate("2026-02-31")).toBe(false);
    expect(isRealCalendarDate("2026-13-01")).toBe(false);
  });
});
