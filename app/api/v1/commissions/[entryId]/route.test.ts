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
const updateMock = mock(async () => new Output(true, ["Comissão atualizada."], [], { id: ENTRY_ID }));
const removeMock = mock(async () => new Output(true, ["Comissão excluída."], [], { id: ENTRY_ID }));

mock.module("@/app/api/v1/utils/teamAccess", () => ({ getTeamAccess: getTeamAccessMock }));
mock.module("@/app/api/useCases/commission/CommissionUseCase", () => ({
  commissionUseCase: { update: updateMock, remove: removeMock },
}));
mock.module("next/server", () => ({ NextRequest, NextResponse, connection: async () => undefined }));

const { PATCH, DELETE } = await import("./route");

const validBody = {
  clientName: "Padaria Atualizada",
  operadora: "Amil",
  closerId: "0c3a2b1d-1111-4222-8333-944455556666",
  saleAmount: 2000,
  commissionPercent: 300,
  startDate: "2026-11-10",
  isAdvanced: false,
};

function makeRequest(method: string, body?: unknown) {
  return new NextRequest(`http://localhost/api/v1/commissions/${ENTRY_ID}`, {
    method,
    headers: { "content-type": "application/json", "x-supabase-user-id": "s-1" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

function makeContext(entryId: string) {
  return { params: Promise.resolve({ entryId }) };
}

beforeEach(() => {
  access.teamMember = { role: "manager", functions: [] };
  updateMock.mockClear();
  removeMock.mockClear();
});

describe("PATCH /api/v1/commissions/[entryId]", () => {
  it("bloqueia operador, mesmo sendo closer", async () => {
    access.teamMember = { role: "operator", functions: ["CLOSER"] };
    const response = await PATCH(makeRequest("PATCH", validBody), makeContext(ENTRY_ID));
    expect(response.status).toBe(403);
    expect(updateMock).not.toHaveBeenCalled();
  });

  it("recusa entryId inválido", async () => {
    const response = await PATCH(makeRequest("PATCH", validBody), makeContext("nao-uuid"));
    expect(response.status).toBe(400);
    expect(updateMock).not.toHaveBeenCalled();
  });

  it("recusa corpo inválido", async () => {
    const response = await PATCH(makeRequest("PATCH", { ...validBody, saleAmount: 0 }), makeContext(ENTRY_ID));
    expect(response.status).toBe(400);
    expect(updateMock).not.toHaveBeenCalled();
  });

  it("atualiza comissão válida e repassa scope ao useCase", async () => {
    const response = await PATCH(makeRequest("PATCH", validBody), makeContext(ENTRY_ID));
    expect(response.status).toBe(200);
    expect(updateMock).toHaveBeenCalledWith(
      { teamId: access.teamId, profileId: "manager-1", timeZone: "America/Sao_Paulo" },
      ENTRY_ID,
      expect.objectContaining({ clientName: "Padaria Atualizada", saleAmount: 2000 }),
    );
  });

  it("mapeia not_found para 404", async () => {
    updateMock.mockResolvedValueOnce(new Output(false, [], ["Comissão não encontrada."], { errorCode: "not_found" }));
    const response = await PATCH(makeRequest("PATCH", validBody), makeContext(ENTRY_ID));
    expect(response.status).toBe(404);
  });
});

describe("DELETE /api/v1/commissions/[entryId]", () => {
  it("bloqueia operador", async () => {
    access.teamMember = { role: "operator", functions: [] };
    const response = await DELETE(makeRequest("DELETE"), makeContext(ENTRY_ID));
    expect(response.status).toBe(403);
    expect(removeMock).not.toHaveBeenCalled();
  });

  it("recusa entryId inválido", async () => {
    const response = await DELETE(makeRequest("DELETE"), makeContext("invalido"));
    expect(response.status).toBe(400);
    expect(removeMock).not.toHaveBeenCalled();
  });

  it("exclui comissão do time e mapeia not_found para 404", async () => {
    const ok = await DELETE(makeRequest("DELETE"), makeContext(ENTRY_ID));
    expect(ok.status).toBe(200);
    expect(removeMock).toHaveBeenCalledWith(
      { teamId: access.teamId, profileId: "manager-1", timeZone: "America/Sao_Paulo" },
      ENTRY_ID,
    );

    removeMock.mockResolvedValueOnce(new Output(false, [], ["Comissão não encontrada."], { errorCode: "not_found" }));
    const missing = await DELETE(makeRequest("DELETE"), makeContext(ENTRY_ID));
    expect(missing.status).toBe(404);
  });
});
