import { beforeEach, describe, expect, it, mock } from "bun:test";
import { NextRequest, NextResponse } from "next/server";
import { Output } from "@/lib/output";

const access = {
  teamId: "6f1c1f0e-2a4b-4c1d-9e0f-1a2b3c4d5e6f",
  profileId: "manager-1",
  userTimezone: "America/Sao_Paulo",
  teamMember: { role: "manager", functions: [] as string[] },
};

const getTeamAccessMock = mock(async () => ({ access }) as unknown);
const getOverviewMock = mock(async () => new Output(true, [], [], { entries: [] }));
const createMock = mock(async () => new Output(true, [], [], { id: "entry-1" }));

mock.module("@/app/api/v1/utils/teamAccess", () => ({ getTeamAccess: getTeamAccessMock }));
mock.module("@/app/api/useCases/commission/CommissionUseCase", () => ({
  commissionUseCase: { getOverview: getOverviewMock, create: createMock },
}));
// Fábrica síncrona com os exports já importados: importar `next/server` dentro da
// própria fábrica travava a suíte no Bun da CI.
mock.module("next/server", () => ({ NextRequest, NextResponse, connection: async () => undefined }));

const { GET, POST } = await import("./route");

const validBody = {
  clientName: "Padaria",
  operadora: "Amil",
  closerId: "0c3a2b1d-1111-4222-8333-944455556666",
  saleAmount: 1500,
  commissionPercent: 520,
  startDate: "2026-11-10",
  isAdvanced: false,
};

function request(method: string, body?: unknown, query = "") {
  return new NextRequest(`http://localhost/api/v1/commissions${query}`, {
    method,
    headers: { "content-type": "application/json", "x-supabase-user-id": "s-1" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

beforeEach(() => {
  access.teamMember = { role: "manager", functions: [] };
  getOverviewMock.mockClear();
  createMock.mockClear();
});

describe("GET /api/v1/commissions", () => {
  it("bloqueia operador, mesmo sendo closer", async () => {
    access.teamMember = { role: "operator", functions: ["CLOSER"] };
    const response = await GET(request("GET"));
    expect(response.status).toBe(403);
    expect(getOverviewMock).not.toHaveBeenCalled();
  });

  it("passa o ano e o fuso do gestor", async () => {
    const response = await GET(request("GET", undefined, "?year=2025"));
    expect(response.status).toBe(200);
    expect(getOverviewMock).toHaveBeenCalledWith({ teamId: access.teamId, profileId: "manager-1", timeZone: "America/Sao_Paulo" }, 2025);
  });

  it("recusa ano inválido", async () => {
    const response = await GET(request("GET", undefined, "?year=abc"));
    expect(response.status).toBe(400);
  });
});

describe("POST /api/v1/commissions", () => {
  it("aceita percentual acima de 400% (sem teto fixo)", async () => {
    const response = await POST(request("POST", validBody));
    expect(response.status).toBe(201);
    const [, input] = createMock.mock.calls[0] as unknown as [unknown, { commissionPercent: number; sdrId: null; leadFinalizedId: null }];
    expect(input.commissionPercent).toBe(520);
    expect(input.sdrId).toBeNull();
    expect(input.leadFinalizedId).toBeNull();
  });

  it("recusa vigência que não existe no calendário", async () => {
    const response = await POST(request("POST", { ...validBody, startDate: "2026-02-31" }));
    expect(response.status).toBe(400);
    expect(createMock).not.toHaveBeenCalled();
  });

  it("exige closer do time (id válido)", async () => {
    const response = await POST(request("POST", { ...validBody, closerId: "Fulano" }));
    expect(response.status).toBe(400);
    expect(createMock).not.toHaveBeenCalled();
  });

  it("recusa valores menores que 0,01 que zeram em centavos", async () => {
    expect((await POST(request("POST", { ...validBody, saleAmount: 0.001 }))).status).toBe(400);
    expect((await POST(request("POST", { ...validBody, commissionPercent: 0.001 }))).status).toBe(400);
    expect(createMock).not.toHaveBeenCalled();
  });

  it("mapeia erro de regra para 422", async () => {
    createMock.mockResolvedValueOnce(new Output(false, [], ["O closer precisa ser um membro deste time."], { errorCode: "invalid" }));
    const response = await POST(request("POST", validBody));
    expect(response.status).toBe(422);
  });
});
