import { beforeEach, describe, expect, it, mock } from "bun:test";
import { NextRequest, NextResponse, after } from "next/server";
import { Output } from "@/lib/output";

// `connection()` lança fora de um request scope do Next (mesmo padrão dos testes de rota existentes).
mock.module("next/server", () => ({
  NextRequest,
  NextResponse,
  after,
  connection: mock(async () => undefined),
}));

mock.module("server-only", () => ({}));

type BackofficeAccessResult =
  | { access: Record<string, unknown>; error?: never; status?: never }
  | { access?: never; error: Output; status: number };

let backofficeResult: BackofficeAccessResult;

// Só getBackofficeAccess é mockado: requireManagerAccess é o real.
mock.module("@/app/api/v1/backoffice/utils/getBackofficeAccess", () => ({
  getBackofficeAccess: mock(async () => backofficeResult),
}));

const restoreTeam = mock(async (_input: { teamId: string; actorProfileId: string }) =>
  new Output(true, ["Time restaurado com sucesso"], [], { teamId: TEAM_ID }),
);

mock.module("@/app/api/useCases/backoffice/backofficeDeletedTeamComposition", () => ({
  backofficeDeletedTeamUseCase: { restoreTeam },
}));

const { POST } = await import("./route");

const TEAM_ID = "11111111-1111-4111-8111-111111111111";
const MANAGER_PROFILE_ID = "33333333-3333-4333-8333-333333333333";
const OPERATOR_PROFILE_ID = "44444444-4444-4444-8444-444444444444";

const managerAccess = {
  supabaseId: "sb-manager",
  profileId: MANAGER_PROFILE_ID,
  backofficeUserId: "bo-manager",
  backofficeEmail: "gestor@corretorstudio.com.br",
  fullAccess: true,
  isOperator: false,
};

const operatorAccess = {
  ...managerAccess,
  profileId: OPERATOR_PROFILE_ID,
  backofficeUserId: "bo-operator",
  fullAccess: false,
  isOperator: true,
};

const request = () =>
  new NextRequest(`http://localhost/api/v1/backoffice/deleted-teams/${TEAM_ID}/restore`, { method: "POST" });
const params = () => ({ params: Promise.resolve({ teamId: TEAM_ID }) });

beforeEach(() => {
  restoreTeam.mockClear();
  restoreTeam.mockImplementation(async () => new Output(true, ["Time restaurado com sucesso"], [], { teamId: TEAM_ID }));
});

describe("POST /api/v1/backoffice/deleted-teams/[teamId]/restore", () => {
  it("sem acesso ao backoffice: devolve o erro de acesso e não restaura", async () => {
    backofficeResult = { error: new Output(false, [], ["Não autenticado"], null), status: 401 };

    const response = await POST(request(), params());

    expect(response.status).toBe(401);
    expect(restoreTeam).not.toHaveBeenCalled();
  });

  it("operador: 403 e nenhuma restauração", async () => {
    backofficeResult = { access: operatorAccess };

    const response = await POST(request(), params());

    expect(response.status).toBe(403);
    expect(restoreTeam).not.toHaveBeenCalled();
  });

  it("gerente: restaura com o perfil do login como autor", async () => {
    backofficeResult = { access: managerAccess };

    const response = await POST(request(), params());

    expect(response.status).toBe(200);
    expect(restoreTeam).toHaveBeenCalledWith({ teamId: TEAM_ID, actorProfileId: MANAGER_PROFILE_ID });
  });

  it("time que não está excluído: 404", async () => {
    backofficeResult = { access: managerAccess };
    restoreTeam.mockImplementation(async () => {
      const output = new Output(false, [], ["Time não está excluído"], { code: "not_deleted" });
      return output;
    });

    const response = await POST(request(), params());

    expect(response.status).toBe(404);
  });

  it("master excluído: 409", async () => {
    backofficeResult = { access: managerAccess };
    restoreTeam.mockImplementation(async () => new Output(false, [], ["O master deste time foi excluído"], { code: "master_deleted" }));

    const response = await POST(request(), params());

    expect(response.status).toBe(409);
  });
});
