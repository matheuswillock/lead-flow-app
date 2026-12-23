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

type AccessResult =
  | { access: Record<string, unknown>; error?: never; status?: never }
  | { access?: never; error: Output; status: number };

let teamAccessResult: AccessResult;

mock.module("@/app/api/v1/utils/teamAccess", () => ({
  getTeamAccess: mock(async () => teamAccessResult),
  isManagerOrMaster: (access: { isMaster: boolean; teamMember: { role: string } }) =>
    access.isMaster || access.teamMember.role === "manager",
}));

mock.module("@/app/api/v1/backoffice/utils/getBackofficeAccess", () => ({
  getBackofficeAccess: mock(async () => ({ error: new Output(false, [], ["Não autenticado"], null), status: 401 })),
}));
mock.module("@/app/api/v1/backoffice/utils/requireManagerAccess", () => ({
  requireManagerAccess: () => null,
}));

const purgeExecute = mock(async (_input: unknown, _options: unknown) => new Output(true, [], [], { status: "purged" }));
const restoreExecute = mock(async (_input: unknown) => new Output(true, [], [], { status: "restored" }));
const listExecute = mock(async (_input: unknown) => new Output(true, [], [], { items: [] }));

const cardExecute = mock(async (_input: unknown) => new Output(true, [], [], { id: "card" }));

mock.module("@/app/api/useCases/deletedLeads/deletedLeadsInstances", () => ({
  purgeDeletedLeadUseCase: { execute: purgeExecute },
  restoreDeletedLeadUseCase: { execute: restoreExecute },
  restoreDeletedLeadsBatchUseCase: { execute: mock(async () => new Output(true, [], [], {})) },
  listDeletedLeadsUseCase: { execute: listExecute },
  getDeletedLeadCardUseCase: { execute: cardExecute },
  listDeletedLeadAuditUseCase: { execute: mock(async () => new Output(true, [], [], { items: [] })) },
}));

const invalidateRestoredLeadCache = mock((_input: { leadId: string; teamId: string }) => undefined);
mock.module("@/lib/cache/invalidation", () => ({
  invalidateRestoredLeadCache,
  invalidateLeadFullCache: mock(() => undefined),
}));

const handleOutcome = mock((_input: { teamId: string; result: unknown }) => undefined);
mock.module("@/app/api/useCases/leads/leadDeletionAlerts", () => ({
  handleLeadDeletionOutcome: handleOutcome,
}));

const { POST: purgePost } = await import("./[id]/purge/route");
const { POST: restorePost } = await import("./[id]/restore/route");
const { GET: listGet } = await import("./route");
const { GET: detailsGet } = await import("./[id]/details/route");

const LEAD_ID = "22222222-2222-4222-8222-222222222222";
const params = (id: string) => ({ params: Promise.resolve({ id }) });

function grant(role: "manager" | "operator") {
  teamAccessResult = {
    access: {
      supabaseId: "sup-1",
      teamId: "11111111-1111-4111-8111-111111111111",
      profileId: "33333333-3333-4333-8333-333333333333",
      isMaster: false,
      teamMember: { role, functions: [] },
    },
  };
}

function purgeRequest(body: unknown) {
  return new NextRequest(`http://localhost/api/v1/leads/deleted/${LEAD_ID}/purge`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  purgeExecute.mockClear();
  restoreExecute.mockClear();
  listExecute.mockClear();
});

describe("GET /api/v1/leads/deleted/{id}/details", () => {
  const detailsRequest = () => new NextRequest(`http://localhost/api/v1/leads/deleted/${LEAD_ID}/details`);
  beforeEach(() => cardExecute.mockClear());

  it("operador recebe 403 e nada é lido", async () => {
    grant("operator");
    expect((await detailsGet(detailsRequest(), params(LEAD_ID))).status).toBe(403);
    expect(cardExecute).not.toHaveBeenCalled();
  });

  it("gestor lê só no time da sessão", async () => {
    grant("manager");
    expect((await detailsGet(detailsRequest(), params(LEAD_ID))).status).toBe(200);
    expect(cardExecute).toHaveBeenCalledWith({ leadId: LEAD_ID, teamId: "11111111-1111-4111-8111-111111111111" });
  });

  it("lead fora do time responde 404", async () => {
    grant("manager");
    cardExecute.mockImplementationOnce(async () => new Output(false, [], ["Lead excluído não encontrado."], { status: "not_found" } as never));
    expect((await detailsGet(detailsRequest(), params(LEAD_ID))).status).toBe(404);
  });
});

describe("POST /api/v1/leads/deleted/{id}/purge", () => {
  it("operador recebe 403 e nada é purgado", async () => {
    grant("operator");
    const response = await purgePost(purgeRequest({ confirmLeadCode: "LD-1" }), params(LEAD_ID));
    expect(response.status).toBe(403);
    expect(purgeExecute).not.toHaveBeenCalled();
  });

  it("id que não é UUID responde 404", async () => {
    grant("manager");
    const response = await purgePost(purgeRequest({ confirmLeadCode: "LD-1" }), params("abc"));
    expect(response.status).toBe(404);
  });

  it("corpo sem confirmLeadCode responde 400", async () => {
    grant("manager");
    const response = await purgePost(purgeRequest({}), params(LEAD_ID));
    expect(response.status).toBe(400);
    expect(purgeExecute).not.toHaveBeenCalled();
  });

  it("pausa da trava responde 429 com Retry-After", async () => {
    grant("manager");
    purgeExecute.mockImplementationOnce(async () =>
      new Output(false, [], ["Exclusão de leads pausada até 12:05: o time excluiu 5 leads em 5 minutos."], {
        status: "paused",
        pausedUntil: new Date("2026-12-22T15:05:00.000Z"),
        retryAfterSeconds: 840,
      }),
    );
    const response = await purgePost(purgeRequest({ confirmLeadCode: "LD-1" }), params(LEAD_ID));
    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBe("840");
  });

  it("código errado responde 400", async () => {
    grant("manager");
    purgeExecute.mockImplementationOnce(async () =>
      new Output(false, [], ["O código informado não confere com o código do lead."], { status: "code_mismatch" }),
    );
    const response = await purgePost(purgeRequest({ confirmLeadCode: "errado" }), params(LEAD_ID));
    expect(response.status).toBe(400);
  });

  it("a 3ª série aberta por purga chega ao alerta (handleLeadDeletionOutcome com series.sendAlertEmail)", async () => {
    grant("manager");
    const series = { burstId: "burst-9", seriesNumber: 3, pausedUntil: new Date(), sendAlertEmail: true };
    purgeExecute.mockImplementationOnce(async () => new Output(true, [], [], { status: "purged", series }));
    handleOutcome.mockClear();

    const response = await purgePost(purgeRequest({ confirmLeadCode: "LD-1" }), params(LEAD_ID));

    expect(response.status).toBe(200);
    expect(handleOutcome).toHaveBeenCalledTimes(1);
    const [call] = handleOutcome.mock.calls as unknown as [{ teamId: string; result: { series: { sendAlertEmail: boolean; burstId: string } } }][];
    expect(call?.[0].teamId).toBe("11111111-1111-4111-8111-111111111111");
    expect(call?.[0].result.series).toEqual(series);
  });

  it("pausa na purga também passa pelo tratamento de saída (log de pausa)", async () => {
    grant("manager");
    handleOutcome.mockClear();
    purgeExecute.mockImplementationOnce(async () =>
      new Output(false, [], ["pausada"], { status: "paused", pausedUntil: new Date(), retryAfterSeconds: 60 }),
    );
    await purgePost(purgeRequest({ confirmLeadCode: "LD-1" }), params(LEAD_ID));
    const [call] = handleOutcome.mock.calls as unknown as [{ result: { status: string } }][];
    expect(call?.[0].result.status).toBe("paused");
  });

  it("sucesso responde 200 e passa o agendamento pós-resposta ao caso de uso", async () => {
    grant("manager");
    const response = await purgePost(purgeRequest({ confirmLeadCode: "LD-1" }), params(LEAD_ID));
    expect(response.status).toBe(200);
    const [, options] = purgeExecute.mock.calls[0] as unknown as [unknown, { afterResponse: unknown }];
    expect(typeof options.afterResponse).toBe("function");
  });
});

describe("POST /api/v1/leads/deleted/{id}/restore", () => {
  it("restauração válida invalida o cache do lead com expiração imediata", async () => {
    grant("manager");
    invalidateRestoredLeadCache.mockClear();
    const response = await restorePost(
      new NextRequest(`http://localhost/api/v1/leads/deleted/${LEAD_ID}/restore`, { method: "POST" }),
      params(LEAD_ID),
    );
    expect(response.status).toBe(200);
    expect(invalidateRestoredLeadCache.mock.calls).toEqual([
      [{ leadId: LEAD_ID, teamId: "11111111-1111-4111-8111-111111111111" }],
    ]);
  });

  it("conflito responde 409 com o código do lead que conflita", async () => {
    grant("manager");
    restoreExecute.mockImplementationOnce(async () =>
      new Output(
        false,
        [],
        ["Não é possível restaurar: já existe um lead aberto com o mesmo e-mail (LD-9 - Outra Maria)."],
        { status: "conflict", field: "email", conflictingLead: { leadCode: "LD-9", name: "Outra Maria" } },
      ),
    );
    const response = await restorePost(
      new NextRequest(`http://localhost/api/v1/leads/deleted/${LEAD_ID}/restore`, { method: "POST" }),
      params(LEAD_ID),
    );
    expect(response.status).toBe(409);
    const body = await response.json();
    expect(body.result.conflictingLead).toEqual({ leadCode: "LD-9", name: "Outra Maria" });
  });

  it("lead mesclado responde 409", async () => {
    grant("manager");
    restoreExecute.mockImplementationOnce(async () => new Output(false, [], ["mesclado"], { status: "merged" }));
    const response = await restorePost(
      new NextRequest(`http://localhost/api/v1/leads/deleted/${LEAD_ID}/restore`, { method: "POST" }),
      params(LEAD_ID),
    );
    expect(response.status).toBe(409);
  });

  it("lead que não está na lixeira responde 404", async () => {
    grant("manager");
    restoreExecute.mockImplementationOnce(async () => new Output(false, [], ["não encontrado"], { status: "not_found" }));
    const response = await restorePost(
      new NextRequest(`http://localhost/api/v1/leads/deleted/${LEAD_ID}/restore`, { method: "POST" }),
      params(LEAD_ID),
    );
    expect(response.status).toBe(404);
  });

  it("operador recebe 403", async () => {
    grant("operator");
    const response = await restorePost(
      new NextRequest(`http://localhost/api/v1/leads/deleted/${LEAD_ID}/restore`, { method: "POST" }),
      params(LEAD_ID),
    );
    expect(response.status).toBe(403);
    expect(restoreExecute).not.toHaveBeenCalled();
  });
});

describe("GET /api/v1/leads/deleted", () => {
  it("operador recebe 403", async () => {
    grant("operator");
    const response = await listGet(new NextRequest("http://localhost/api/v1/leads/deleted"));
    expect(response.status).toBe(403);
  });

  it("pageSize fora de 10/25/50/100 responde 400", async () => {
    grant("manager");
    const response = await listGet(new NextRequest("http://localhost/api/v1/leads/deleted?pageSize=15"));
    expect(response.status).toBe(400);
    expect(listExecute).not.toHaveBeenCalled();
  });

  it("gerente recebe a lista do próprio time, sem o time vir da URL", async () => {
    grant("manager");
    const response = await listGet(
      new NextRequest("http://localhost/api/v1/leads/deleted?pageSize=50&teamId=99999999-9999-4999-8999-999999999999"),
    );
    expect(response.status).toBe(200);
    const [input] = listExecute.mock.calls[0] as unknown as [{ scope: { kind: string; teamId: string } }];
    expect(input.scope).toEqual({ kind: "team", teamId: "11111111-1111-4111-8111-111111111111" });
  });
});
