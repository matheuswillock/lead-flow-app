import { beforeEach, describe, expect, it, mock } from "bun:test";

type Args = Record<string, any>;

const row = {
  id: "entry-1",
  leadFinalizedId: null,
  clientName: "Padaria",
  operadora: "Amil",
  origin: null,
  production: null,
  saleAmount: "1000.00",
  commissionPercent: "150.00",
  startDate: new Date("2026-11-10T12:00:00.000Z"),
  isAdvanced: false,
  advanceFeePercent: null,
  notes: null,
  createdAt: new Date("2026-11-10T12:00:00.000Z"),
  sdr: null,
  closer: { id: "closer-1", fullName: null, email: "caio@corretora.com" },
  installments: [
    { id: "i1", number: 1, percent: "100.00", amount: "1000.00", dueMonth: new Date("2026-11-01T00:00:00.000Z"), status: "received", receivedAt: new Date("2026-11-20T00:00:00.000Z") },
  ],
};

const findFirstMock = mock(async (_args: Args) => null as unknown);
const updateMock = mock(async (_args: Args) => row);
const deleteManyInstallmentsMock = mock(async (_args: Args) => ({ count: 2 }));
const updateManyInstallmentsMock = mock(async (_args: Args) => ({ count: 1 }));
const deleteManyEntriesMock = mock(async (_args: Args) => ({ count: 1 }));

const client = {
  commissionEntry: { findFirst: findFirstMock, update: updateMock, deleteMany: deleteManyEntriesMock },
  commissionInstallment: { deleteMany: deleteManyInstallmentsMock, updateMany: updateManyInstallmentsMock },
};

mock.module("@/app/api/infra/data/prisma", () => ({
  prisma: { ...client, $transaction: async (callback: (tx: typeof client) => Promise<unknown>) => callback(client) },
}));

const { CommissionRepository, startDateToStorage } = await import("./CommissionRepository");

const data = {
  clientName: "Padaria",
  operadora: "Amil",
  sdrId: null,
  closerId: "closer-1",
  origin: null,
  production: null,
  saleAmount: 1000,
  commissionPercent: 150,
  startDate: "2026-11-10",
  isAdvanced: false,
  advanceFeePercent: null,
  notes: null,
};

const plan = [
  { number: 1, percent: 100, amount: 1000, dueMonthKey: "2026-11" },
  { number: 2, percent: 50, amount: 500, dueMonthKey: "2026-12" },
];

beforeEach(() => {
  findFirstMock.mockReset();
  updateMock.mockClear();
  deleteManyInstallmentsMock.mockClear();
  updateManyInstallmentsMock.mockClear();
  deleteManyEntriesMock.mockClear();
});

describe("CommissionRepository.update", () => {
  it("mantém recebida a parcela que já tinha sido recebida", async () => {
    const receivedAt = new Date("2026-11-20T00:00:00.000Z");
    findFirstMock.mockResolvedValue({ id: "entry-1", isAdvanced: false, installments: [{ number: 1, receivedAt }] });

    const result = await new CommissionRepository().update({ teamId: "team-1", entryId: "entry-1", profileId: "m-1", data, plan });

    expect(findFirstMock.mock.calls[0][0].where).toEqual({ id: "entry-1", teamId: "team-1" });
    const created = updateMock.mock.calls[0][0].data.installments.create;
    expect(created[0]).toMatchObject({ number: 1, status: "received", receivedAt });
    expect(created[1]).toMatchObject({ number: 2, status: "pending", receivedAt: null });
    expect(created[1].dueMonth.toISOString()).toBe("2026-12-01T00:00:00.000Z");
    expect(result?.closer).toEqual({ id: "closer-1", name: "caio@corretora.com" });
    expect(result?.saleAmount).toBe(1000);
  });

  it("desfaz o recebimento em bloco quando a antecipação é retirada", async () => {
    findFirstMock.mockResolvedValue({
      id: "entry-1",
      isAdvanced: true,
      installments: [{ number: 1, receivedAt: new Date() }, { number: 2, receivedAt: new Date() }],
    });

    await new CommissionRepository().update({ teamId: "team-1", entryId: "entry-1", profileId: "m-1", data, plan });

    const created = updateMock.mock.calls[0][0].data.installments.create;
    expect(created.every((item: Args) => item.status === "pending")).toBe(true);
    expect(updateMock.mock.calls[0][0].data.advanceFeePercent).toBeNull();
  });

  it("não mexe em comissão de outro time", async () => {
    findFirstMock.mockResolvedValue(null);
    const result = await new CommissionRepository().update({ teamId: "team-2", entryId: "entry-1", profileId: "m-1", data, plan });
    expect(result).toBeNull();
    expect(deleteManyInstallmentsMock).not.toHaveBeenCalled();
  });
});

describe("CommissionRepository escopo do time", () => {
  it("marca parcela só dentro do time", async () => {
    findFirstMock.mockResolvedValue(row);
    await new CommissionRepository().setInstallmentReceived({ teamId: "team-1", entryId: "entry-1", number: 2, receivedAt: null });
    expect(updateManyInstallmentsMock.mock.calls[0][0].where).toEqual({ entryId: "entry-1", number: 2, entry: { teamId: "team-1" } });
    expect(updateManyInstallmentsMock.mock.calls[0][0].data).toEqual({ status: "pending", receivedAt: null });
  });

  it("exclui só dentro do time", async () => {
    deleteManyEntriesMock.mockResolvedValue({ count: 0 });
    expect(await new CommissionRepository().delete("team-2", "entry-1")).toBe(false);
    expect(deleteManyEntriesMock.mock.calls[0][0].where).toEqual({ id: "entry-1", teamId: "team-2" });
  });
});

describe("startDateToStorage", () => {
  it("grava ao meio-dia UTC para o dia não mudar no Brasil", () => {
    expect(startDateToStorage("2026-01-01").toISOString()).toBe("2026-01-01T12:00:00.000Z");
  });
});
