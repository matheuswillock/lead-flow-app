import { describe, expect, it } from "bun:test";
import { initialFormState, validateCommissionForm } from "./CommissionFormSheet";

const members = [
  { id: "sdr-1", name: "Ana", isSdr: true, isCloser: false },
  { id: "closer-1", name: "Caio", isSdr: false, isCloser: true },
];

describe("formulário de comissão", () => {
  it("preenche a partir da venda do CRM e ignora quem não é do time", () => {
    const state = initialFormState(
      {
        mode: "create",
        sale: {
          leadFinalizedId: "sale-1",
          clientName: "Padaria",
          operadora: "Amil",
          saleAmount: 1500.5,
          startDate: "2026-11-10",
          sdrId: "ex-sdr",
          closerId: "closer-1",
        },
      },
      members,
    );

    expect(state).toMatchObject({
      clientName: "Padaria",
      operadora: "Amil",
      saleAmount: "1500,5",
      startDate: "2026-11-10",
      sdrId: "none",
      closerId: "closer-1",
    });
  });

  it("monta o payload com SDR opcional e taxa só na antecipação", () => {
    const base = initialFormState({ mode: "create" }, members);
    const { payload, errors } = validateCommissionForm({
      ...base,
      clientName: " Padaria ",
      operadora: "Bradesco",
      closerId: "closer-1",
      saleAmount: "1.500,00",
      commissionPercent: "450",
      startDate: "2026-12-01",
      advanceFeePercent: "10",
    });

    expect(errors).toEqual({});
    expect(payload).toMatchObject({
      clientName: "Padaria",
      sdrId: null,
      saleAmount: 1500,
      commissionPercent: 450,
      isAdvanced: false,
      advanceFeePercent: null,
    });
  });

  it("aponta os campos que faltam, inclusive o closer", () => {
    const { payload, errors } = validateCommissionForm({
      ...initialFormState({ mode: "create" }, members),
      isAdvanced: true,
      advanceFeePercent: "120",
    });

    expect(payload).toBeNull();
    expect(Object.keys(errors).sort()).toEqual(
      ["advanceFeePercent", "clientName", "closerId", "commissionPercent", "operadora", "saleAmount", "startDate"].sort(),
    );
  });

  it("recusa data inexistente no calendário e valores menores que 0,01", () => {
    const { payload, errors } = validateCommissionForm({
      ...initialFormState({ mode: "create" }, members),
      clientName: "Padaria",
      operadora: "Amil",
      closerId: "closer-1",
      saleAmount: "0,001",
      commissionPercent: "0,001",
      startDate: "2026-02-31",
    });

    expect(payload).toBeNull();
    expect(errors.saleAmount).toBeDefined();
    expect(errors.commissionPercent).toBeDefined();
    expect(errors.startDate).toBeDefined();
  });
});
