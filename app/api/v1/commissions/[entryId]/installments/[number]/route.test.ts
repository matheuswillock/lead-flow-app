import { beforeEach, describe, expect, it, mock } from "bun:test";
import { NextRequest, NextResponse } from "next/server";
import { Output } from "@/lib/output";

const access = {
  teamId: "6f1c1f0e-2a4b-4c1d-9e0f-1a2b3c4d5e6f",
  profileId: "manager-1",
  userTimezone: "America/Sao_Paulo",
  teamMember: { role: "manager", functions: [] as string[] },
};

const ENTRY_ID = "11111111-1111-4111-8111-111111111111";

const getTeamAccessMock = mock(async () => ({ access }) as unknown);
const setInstallmentReceivedMock = mock(async () => new Output(true, ["Parcela marcada como recebida."], [], { id: ENTRY_ID }));

mock.module("@/app/api/v1/utils/teamAccess", () => ({ getTeamAccess: getTeamAccessMock }));
mock.module("@/app/api/useCases/commission/CommissionUseCase", () => ({
  commissionUseCase: { setInstallmentReceived: setInstallmentReceivedMock },
}));
mock.module("next/server", () => ({ NextRequest, NextResponse, connection: async () => undefined }));

const { PATCH } = await import("./route");

function makeRequest(body?: unknown) {
  return new NextRequest(`http://localhost/api/v1/commissions/${ENTRY_ID}/installments/1`, {
    method: "PATCH",
    headers: { "content-type": "application/json", "x-supabase-user-id": "s-1" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

function makeContext(entryId: string, number: string) {
  return { params: Promise.resolve({ entryId, number }) };
}

beforeEach(() => {
  access.teamMember = { role: "manager", functions: [] };
  setInstallmentReceivedMock.mockClear();
});

describe("PATCH /api/v1/commissions/[entryId]/installments/[number]", () => {
  it("bloqueia operador, mesmo sendo closer", async () => {
    access.teamMember = { role: "operator", functions: ["CLOSER"] };
    const response = await PATCH(makeRequest({ received: true }), makeContext(ENTRY_ID, "1"));
    expect(response.status).toBe(403);
    expect(setInstallmentReceivedMock).not.toHaveBeenCalled();
  });

  it("recusa parcela fora do intervalo ou entryId inválido", async () => {
    expect((await PATCH(makeRequest({ received: true }), makeContext("bad", "1"))).status).toBe(400);
    expect((await PATCH(makeRequest({ received: true }), makeContext(ENTRY_ID, "0"))).status).toBe(400);
    expect((await PATCH(makeRequest({ received: true }), makeContext(ENTRY_ID, "101"))).status).toBe(400);
    expect(setInstallmentReceivedMock).not.toHaveBeenCalled();
  });

  it("recusa corpo sem booleano received", async () => {
    const response = await PATCH(makeRequest({ received: "sim" }), makeContext(ENTRY_ID, "1"));
    expect(response.status).toBe(400);
    expect(setInstallmentReceivedMock).not.toHaveBeenCalled();
  });

  it("atualiza a parcela e repassa número coerido ao useCase", async () => {
    const response = await PATCH(makeRequest({ received: true }), makeContext(ENTRY_ID, "2"));
    expect(response.status).toBe(200);
    expect(setInstallmentReceivedMock).toHaveBeenCalledWith(
      { teamId: access.teamId, profileId: "manager-1", timeZone: "America/Sao_Paulo" },
      ENTRY_ID,
      2,
      true,
    );
  });

  it("mapeia erro de comissão antecipada para 422 e inexistente para 404", async () => {
    setInstallmentReceivedMock.mockResolvedValueOnce(
      new Output(false, [], ["Comissão antecipada já conta como recebida."], { errorCode: "invalid" }),
    );
    expect((await PATCH(makeRequest({ received: false }), makeContext(ENTRY_ID, "1"))).status).toBe(422);

    setInstallmentReceivedMock.mockResolvedValueOnce(
      new Output(false, [], ["Parcela não encontrada."], { errorCode: "not_found" }),
    );
    expect((await PATCH(makeRequest({ received: true }), makeContext(ENTRY_ID, "9"))).status).toBe(404);
  });
});
