import { beforeEach, describe, expect, it, mock } from "bun:test";

mock.module("@/app/api/infra/data/prisma", () => ({ prisma: {} }));

const { CommissionUseCase } = await import("./CommissionUseCase");
const { DuplicateCommissionSaleError } = await import("@/app/api/infra/data/repositories/commission/ICommissionRepository");
type Repository = import("@/app/api/infra/data/repositories/commission/ICommissionRepository").ICommissionRepository;
type EntryRecord = import("@/app/api/infra/data/repositories/commission/ICommissionRepository").CommissionEntryRecord;

const scope = { teamId: "team-1", profileId: "manager-1", timeZone: "America/Sao_Paulo" };

const writeData = {
  clientName: "Padaria Pão Bom",
  operadora: "Bradesco",
  sdrId: "sdr-1",
  closerId: "closer-1",
  origin: "Outbound",
  production: null,
  saleAmount: 1500,
  commissionPercent: 280,
  startDate: "2026-11-10",
  isAdvanced: false,
  advanceFeePercent: null,
  notes: null,
};

function entryRecord(overrides: Partial<EntryRecord> = {}): EntryRecord {
  return {
    id: "entry-1",
    leadFinalizedId: null,
    clientName: writeData.clientName,
    operadora: writeData.operadora,
    sdr: { id: "sdr-1", name: "Ana" },
    closer: { id: "closer-1", name: "Caio" },
    origin: "Outbound",
    production: null,
    saleAmount: 1500,
    commissionPercent: 280,
    startDate: "2026-11-10",
    isAdvanced: false,
    advanceFeePercent: null,
    notes: null,
    createdAt: "2026-11-10T12:00:00.000Z",
    installments: [
      { id: "i1", number: 1, percent: 100, amount: 1500, dueMonthKey: "2026-11", status: "received", receivedAt: "2026-11-20T12:00:00.000Z" },
      { id: "i2", number: 2, percent: 100, amount: 1500, dueMonthKey: "2026-12", status: "pending", receivedAt: null },
      { id: "i3", number: 3, percent: 80, amount: 1200, dueMonthKey: "2027-01", status: "pending", receivedAt: null },
    ],
    ...overrides,
  };
}

function createRepository() {
  return {
    listByTeamAndYear: mock(async () => [entryRecord()]),
    findById: mock(async () => entryRecord() as EntryRecord | null),
    create: mock(async () => entryRecord()),
    update: mock(async () => entryRecord() as EntryRecord | null),
    delete: mock(async () => true),
    setInstallmentReceived: mock(async () => entryRecord() as EntryRecord | null),
    listTeamMembers: mock(async () => [
      { id: "sdr-1", name: "Ana", isSdr: true, isCloser: false },
      { id: "closer-1", name: "Caio", isSdr: false, isCloser: true },
    ]),
    listUncommissionedSales: mock(async () => ({
      sales: [
        { leadFinalizedId: "sale-1", clientName: "Mercado", operadora: "Amil", saleAmount: 900, startDate: "2026-11-01", sdrId: null, closerId: "closer-1" },
      ],
      total: 250,
    })),
    findUncommissionedSale: mock(async () => null as Awaited<ReturnType<Repository["findUncommissionedSale"]>>),
  } satisfies Repository;
}

let repository: ReturnType<typeof createRepository>;
let useCase: InstanceType<typeof CommissionUseCase>;

beforeEach(() => {
  repository = createRepository();
  useCase = new CommissionUseCase(repository);
});

describe("CommissionUseCase.create", () => {
  it("grava as parcelas mensais calculadas a partir da vigência", async () => {
    const output = await useCase.create(scope, { ...writeData, leadFinalizedId: null });

    expect(output.isValid).toBe(true);
    const call = repository.create.mock.calls[0] as unknown as [Parameters<Repository["create"]>[0]];
    expect(call[0].plan.map((item) => [item.percent, item.amount, item.dueMonthKey])).toEqual([
      [100, 1500, "2026-11"],
      [100, 1500, "2026-12"],
      [80, 1200, "2027-01"],
    ]);
    expect(call[0].teamId).toBe("team-1");
  });

  it("recusa closer que não é membro do time", async () => {
    const output = await useCase.create(scope, { ...writeData, closerId: "outsider", leadFinalizedId: null });

    expect(output.isValid).toBe(false);
    expect(output.result).toEqual({ errorCode: "invalid" });
    expect(repository.create).not.toHaveBeenCalled();
  });

  it("recusa SDR que não é membro do time", async () => {
    const output = await useCase.create(scope, { ...writeData, sdrId: "outsider", leadFinalizedId: null });

    expect(output.errorMessages[0]).toContain("SDR");
    expect(repository.create).not.toHaveBeenCalled();
  });

  it("aceita venda sem SDR", async () => {
    const output = await useCase.create(scope, { ...writeData, sdrId: null, leadFinalizedId: null });
    expect(output.isValid).toBe(true);
  });

  it("recusa venda do CRM de outro time ou já lançada", async () => {
    const output = await useCase.create(scope, { ...writeData, leadFinalizedId: "sale-9" });

    expect(output.isValid).toBe(false);
    expect(repository.findUncommissionedSale).toHaveBeenCalledWith("team-1", "sale-9");
    expect(repository.create).not.toHaveBeenCalled();
  });

  it("exige a taxa quando a comissão é antecipada", async () => {
    const output = await useCase.create(scope, { ...writeData, isAdvanced: true, advanceFeePercent: null, leadFinalizedId: null });
    expect(output.errorMessages[0]).toContain("taxa");
  });

  it("trata corrida de duplicidade da venda do CRM como erro de regra", async () => {
    repository.findUncommissionedSale.mockResolvedValueOnce({
      leadFinalizedId: "sale-1",
      clientName: "Mercado",
      operadora: "Amil",
      saleAmount: 900,
      startDate: "2026-11-01",
      sdrId: null,
      closerId: "closer-1",
    });
    repository.create.mockRejectedValueOnce(new DuplicateCommissionSaleError());

    const output = await useCase.create(scope, { ...writeData, leadFinalizedId: "sale-1" });
    expect(output.isValid).toBe(false);
    expect(output.result).toEqual({ errorCode: "invalid" });
  });
});

describe("CommissionUseCase.setInstallmentReceived", () => {
  it("marca a parcela do time", async () => {
    const output = await useCase.setInstallmentReceived(scope, "entry-1", 2, true);

    expect(output.isValid).toBe(true);
    const call = repository.setInstallmentReceived.mock.calls[0] as unknown as [{ number: number; receivedAt: Date | null }];
    expect(call[0].number).toBe(2);
    expect(call[0].receivedAt).toBeInstanceOf(Date);
  });

  it("devolve not_found para comissão de outro time", async () => {
    repository.findById.mockResolvedValue(null);
    const output = await useCase.setInstallmentReceived(scope, "entry-x", 1, true);
    expect(output.result).toEqual({ errorCode: "not_found" });
  });

  it("não deixa mexer em parcela de comissão antecipada", async () => {
    repository.findById.mockResolvedValue(entryRecord({ isAdvanced: true, advanceFeePercent: 10 }));
    const output = await useCase.setInstallmentReceived(scope, "entry-1", 2, false);
    expect(output.isValid).toBe(false);
    expect(repository.setInstallmentReceived).not.toHaveBeenCalled();
  });
});

describe("CommissionUseCase.getOverview", () => {
  it("devolve totais, resumo mensal, membros e vendas do CRM sem comissão", async () => {
    const output = await useCase.getOverview(scope, 2026);

    expect(output.isValid).toBe(true);
    expect(output.result.kpis).toMatchObject({ gross: 4200, received: 1500, pending: 2700, salesCount: 1 });
    expect(output.result.monthly).toHaveLength(12);
    expect(output.result.monthly[10]).toMatchObject({ monthKey: "2026-11", salesCount: 1, firstInstallment: 1500 });
    expect(output.result.members).toHaveLength(2);
    expect(output.result.uncommissionedSales).toHaveLength(1);
    expect(output.result.uncommissionedSalesTotal).toBe(250);
    expect(output.result.entries[0].installments[0].state).toBe("received");
  });

  it("não vaza erro interno", async () => {
    repository.listByTeamAndYear.mockRejectedValue(new Error("db down"));
    const output = await useCase.getOverview(scope, 2026);
    expect(output.isValid).toBe(false);
    expect(output.errorMessages[0]).not.toContain("db down");
  });
});

describe("CommissionUseCase.update e remove", () => {
  it("devolve not_found quando a comissão não é do time", async () => {
    repository.update.mockResolvedValue(null);
    const output = await useCase.update(scope, "entry-x", writeData);
    expect(output.result).toEqual({ errorCode: "not_found" });
  });

  it("exclui pelo time", async () => {
    const output = await useCase.remove(scope, "entry-1");
    expect(output.isValid).toBe(true);
    expect(repository.delete).toHaveBeenCalledWith("team-1", "entry-1");
  });
});
