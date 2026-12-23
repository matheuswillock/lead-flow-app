import { beforeEach, describe, expect, it, mock } from "bun:test";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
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

mock.module("@/app/api/v1/utils/teamAccess", () => ({
  getTeamAccess: mock(async () => ({ error: new Output(false, [], ["não usado"], null), status: 500 })),
  isManagerOrMaster: () => false,
}));

type BackofficeAccessResult =
  | { access: Record<string, unknown>; error?: never; status?: never }
  | { access?: never; error: Output; status: number };

let backofficeResult: BackofficeAccessResult;

// Só getBackofficeAccess é mockado: requireManagerAccess é o real, para o controle negativo ter efeito.
mock.module("@/app/api/v1/backoffice/utils/getBackofficeAccess", () => ({
  getBackofficeAccess: mock(async () => backofficeResult),
}));

const listExecute = mock(async (_input: unknown) => new Output(true, [], [], { items: [] }));
const auditExecute = mock(async (_input: unknown) => new Output(true, [], [], { items: [] }));
const cardExecute = mock(async (_input: unknown) => new Output(true, [], [], { id: "card" }));
const restoreExecute = mock(async (_input: unknown) => new Output(true, [], [], { status: "restored" }));
const batchExecute = mock(async (_input: unknown) => new Output(true, [], [], { results: [], restored: 0, failed: 0 }));

mock.module("@/app/api/useCases/deletedLeads/deletedLeadsInstances", () => ({
  listDeletedLeadsUseCase: { execute: listExecute },
  listDeletedLeadAuditUseCase: { execute: auditExecute },
  getDeletedLeadCardUseCase: { execute: cardExecute },
  restoreDeletedLeadUseCase: { execute: restoreExecute },
  restoreDeletedLeadsBatchUseCase: { execute: batchExecute },
}));

const invalidateRestoredLeadCache = mock((_input: { leadId: string; teamId: string }) => undefined);
mock.module("@/lib/cache/invalidation", () => ({
  invalidateRestoredLeadCache,
}));

const { GET: listGet } = await import("./route");
const { GET: auditGet } = await import("./[id]/audit/route");
const { GET: detailsGet } = await import("./[id]/details/route");
const { POST: restorePost } = await import("./[id]/restore/route");
const { POST: batchPost } = await import("./restore/route");

const MANAGER_PROFILE_ID = "33333333-3333-4333-8333-333333333333";
const OPERATOR_PROFILE_ID = "44444444-4444-4444-8444-444444444444";
const LEAD_ID = "22222222-2222-4222-8222-222222222222";
const TEAM_ID = "11111111-1111-4111-8111-111111111111";
const OTHER_TEAM_ID = "55555555-5555-4555-8555-555555555555";
const CLIENT_ID = "66666666-6666-4666-8666-666666666666";
const params = (id: string) => ({ params: Promise.resolve({ id }) });

function grant(isOperator: boolean) {
  backofficeResult = {
    access: {
      supabaseId: "sup-bo",
      profileId: isOperator ? OPERATOR_PROFILE_ID : MANAGER_PROFILE_ID,
      backofficeUserId: "bo-user",
      backofficeEmail: "bo@example.test",
      fullAccess: !isOperator,
      isOperator,
    },
  };
}

function deny(status: number) {
  backofficeResult = { error: new Output(false, [], ["Não autenticado"], null), status };
}

function request(path: string, init: { method?: string; body?: unknown } = {}) {
  return new NextRequest(`http://localhost${path}`, {
    method: init.method ?? "GET",
    headers: { "content-type": "application/json" },
    ...(init.body !== undefined ? { body: JSON.stringify(init.body) } : {}),
  });
}

function calls(mocked: { mock: { calls: unknown[][] } }): unknown[] {
  return mocked.mock.calls.map((call) => call[0]);
}

beforeEach(() => {
  listExecute.mockClear();
  auditExecute.mockClear();
  cardExecute.mockClear();
  restoreExecute.mockClear();
  batchExecute.mockClear();
  invalidateRestoredLeadCache.mockClear();
});

describe("rotas do backoffice da lixeira: sem acesso ao backoffice", () => {
  it("devolve o status do getBackofficeAccess e não chama o caso de uso (5 rotas)", async () => {
    deny(401);
    expect((await listGet(request("/api/v1/backoffice/deleted-leads"))).status).toBe(401);
    expect((await auditGet(request(`/api/v1/backoffice/deleted-leads/${LEAD_ID}/audit`), params(LEAD_ID))).status).toBe(401);
    expect(
      (await restorePost(request(`/api/v1/backoffice/deleted-leads/${LEAD_ID}/restore`, { method: "POST", body: { kind: "backoffice" } }), params(LEAD_ID))).status,
    ).toBe(401);
    expect(
      (await batchPost(request("/api/v1/backoffice/deleted-leads/restore", { method: "POST", body: { items: [{ leadId: LEAD_ID, kind: "backoffice" }] } }))).status,
    ).toBe(401);
    expect((await detailsGet(request(`/api/v1/backoffice/deleted-leads/${LEAD_ID}/details`), params(LEAD_ID))).status).toBe(401);
    expect(listExecute).not.toHaveBeenCalled();
    expect(auditExecute).not.toHaveBeenCalled();
    expect(cardExecute).not.toHaveBeenCalled();
    expect(restoreExecute).not.toHaveBeenCalled();
    expect(batchExecute).not.toHaveBeenCalled();
  });
});

describe("rotas do backoffice da lixeira: operador do backoffice", () => {
  beforeEach(() => grant(true));

  it("GET lista: 403 e sem chamar o caso de uso", async () => {
    const response = await listGet(request("/api/v1/backoffice/deleted-leads"));
    expect(response.status).toBe(403);
    expect(listExecute).not.toHaveBeenCalled();
  });

  it("GET audit: 403 e sem chamar o caso de uso", async () => {
    const response = await auditGet(request(`/api/v1/backoffice/deleted-leads/${LEAD_ID}/audit`), params(LEAD_ID));
    expect(response.status).toBe(403);
    expect(auditExecute).not.toHaveBeenCalled();
  });

  it("GET details: 403 e sem chamar o caso de uso", async () => {
    const response = await detailsGet(request(`/api/v1/backoffice/deleted-leads/${LEAD_ID}/details`), params(LEAD_ID));
    expect(response.status).toBe(403);
    expect(cardExecute).not.toHaveBeenCalled();
  });

  it("POST restore: 403 e sem chamar o caso de uso", async () => {
    const response = await restorePost(
      request(`/api/v1/backoffice/deleted-leads/${LEAD_ID}/restore`, { method: "POST", body: { kind: "backoffice" } }),
      params(LEAD_ID),
    );
    expect(response.status).toBe(403);
    expect(restoreExecute).not.toHaveBeenCalled();
  });

  it("POST restore em lote: 403 e sem chamar o caso de uso", async () => {
    const response = await batchPost(
      request("/api/v1/backoffice/deleted-leads/restore", {
        method: "POST",
        body: { items: [{ leadId: LEAD_ID, kind: "backoffice" }] },
      }),
    );
    expect(response.status).toBe(403);
    expect(batchExecute).not.toHaveBeenCalled();
  });
});

describe("rotas do backoffice da lixeira: gerente", () => {
  beforeEach(() => grant(false));

  it("GET lista: 200 e leva o kind ao escopo (todos os times e backoffice)", async () => {
    const response = await listGet(request("/api/v1/backoffice/deleted-leads?kind=all&pageSize=50"));
    expect(response.status).toBe(200);
    const [input] = calls(listExecute) as Array<{ scope: { kind: string; leadKinds: string[] } }>;
    expect(input?.scope).toEqual({ kind: "backoffice", leadKinds: ["studio", "backoffice"] });
  });

  it("GET lista: pageSize fora do contrato responde 400", async () => {
    const response = await listGet(request("/api/v1/backoffice/deleted-leads?pageSize=15"));
    expect(response.status).toBe(400);
    expect(listExecute).not.toHaveBeenCalled();
  });

  it("GET lista com masterId: 200 e o escopo fica só nos leads de estúdio daquele cliente", async () => {
    const response = await listGet(request(`/api/v1/backoffice/deleted-leads?masterId=${CLIENT_ID}`));
    expect(response.status).toBe(200);
    expect(calls(listExecute)[0]).toMatchObject({
      scope: { kind: "backoffice", leadKinds: ["studio"], masterId: CLIENT_ID },
    });
  });

  it("GET lista com masterId que não é UUID: 400 e sem chamar o caso de uso", async () => {
    const response = await listGet(request("/api/v1/backoffice/deleted-leads?masterId=abc"));
    expect(response.status).toBe(400);
    expect(listExecute).not.toHaveBeenCalled();
  });

  it("GET lista com masterId e kind=backoffice: 400 com mensagem clara e sem chamar o caso de uso", async () => {
    const response = await listGet(request(`/api/v1/backoffice/deleted-leads?masterId=${CLIENT_ID}&kind=backoffice`));
    expect(response.status).toBe(400);
    const body = (await response.json()) as { errorMessages: string[] };
    expect(body.errorMessages[0]).toContain("kind=backoffice");
    expect(listExecute).not.toHaveBeenCalled();
  });

  it("GET audit: 200 sem filtro de time (visão do backoffice)", async () => {
    const response = await auditGet(request(`/api/v1/backoffice/deleted-leads/${LEAD_ID}/audit`), params(LEAD_ID));
    expect(response.status).toBe(200);
    expect(calls(auditExecute)[0]).toEqual({ leadId: LEAD_ID, teamId: null });
  });

  it("POST restore de lead de backoffice: 200 e o autor vem do acesso do servidor, nunca do corpo", async () => {
    const response = await restorePost(
      request(`/api/v1/backoffice/deleted-leads/${LEAD_ID}/restore`, {
        method: "POST",
        body: { kind: "backoffice", actorProfileId: OPERATOR_PROFILE_ID },
      }),
      params(LEAD_ID),
    );
    expect(response.status).toBe(200);
    expect(calls(restoreExecute)[0]).toEqual({
      leadId: LEAD_ID,
      kind: "backoffice",
      teamId: null,
      actorProfileId: MANAGER_PROFILE_ID,
      source: "backoffice",
    });
    expect(invalidateRestoredLeadCache).not.toHaveBeenCalled();
  });

  it("POST restore de lead de estúdio: 200 e invalida o cache do time daquele lead", async () => {
    const response = await restorePost(
      request(`/api/v1/backoffice/deleted-leads/${LEAD_ID}/restore`, {
        method: "POST",
        body: { kind: "studio", teamId: TEAM_ID },
      }),
      params(LEAD_ID),
    );
    expect(response.status).toBe(200);
    expect(invalidateRestoredLeadCache).toHaveBeenCalledWith({ leadId: LEAD_ID, teamId: TEAM_ID });
  });

  it("POST restore de estúdio sem teamId: 400 e sem chamar o caso de uso", async () => {
    const response = await restorePost(
      request(`/api/v1/backoffice/deleted-leads/${LEAD_ID}/restore`, { method: "POST", body: { kind: "studio" } }),
      params(LEAD_ID),
    );
    expect(response.status).toBe(400);
    expect(restoreExecute).not.toHaveBeenCalled();
  });

  it("POST restore com id que não é UUID: 404", async () => {
    const response = await restorePost(
      request("/api/v1/backoffice/deleted-leads/abc/restore", { method: "POST", body: { kind: "backoffice" } }),
      params("abc"),
    );
    expect(response.status).toBe(404);
    expect(restoreExecute).not.toHaveBeenCalled();
  });

  it("GET details: 200 sem filtro de time; id que não é UUID responde 404", async () => {
    const response = await detailsGet(request(`/api/v1/backoffice/deleted-leads/${LEAD_ID}/details`), params(LEAD_ID));
    expect(response.status).toBe(200);
    expect(calls(cardExecute)).toEqual([{ leadId: LEAD_ID, teamId: null }]);
    expect((await detailsGet(request("/api/v1/backoffice/deleted-leads/abc/details"), params("abc"))).status).toBe(404);
    expect(cardExecute).toHaveBeenCalledTimes(1);
  });

  it("GET audit com id que não é UUID: 404", async () => {
    const response = await auditGet(request("/api/v1/backoffice/deleted-leads/abc/audit"), params("abc"));
    expect(response.status).toBe(404);
    expect(auditExecute).not.toHaveBeenCalled();
  });

  it("lote com 0 itens: 400", async () => {
    const response = await batchPost(
      request("/api/v1/backoffice/deleted-leads/restore", { method: "POST", body: { items: [] } }),
    );
    expect(response.status).toBe(400);
    expect(batchExecute).not.toHaveBeenCalled();
  });

  it("lote com 101 itens: 400", async () => {
    const items = Array.from({ length: 101 }, () => ({ leadId: LEAD_ID, kind: "backoffice" }));
    const response = await batchPost(
      request("/api/v1/backoffice/deleted-leads/restore", { method: "POST", body: { items } }),
    );
    expect(response.status).toBe(400);
    expect(batchExecute).not.toHaveBeenCalled();
  });

  it("lote com falha parcial: 200 com o resultado por lead, e cache invalidado só para o estúdio restaurado", async () => {
    const studioOk = "66666666-6666-4666-8666-666666666666";
    const studioFail = "77777777-7777-4777-8777-777777777777";
    const backofficeOk = "88888888-8888-4888-8888-888888888888";
    batchExecute.mockImplementationOnce(async () =>
      new Output(true, [], [], {
        results: [
          { leadId: studioOk, kind: "studio", status: "restored", restored: true, message: null },
          { leadId: studioFail, kind: "studio", status: "conflict", restored: false, message: "conflito" },
          { leadId: backofficeOk, kind: "backoffice", status: "restored", restored: true, message: null },
        ],
        restored: 2,
        failed: 1,
      }),
    );

    const response = await batchPost(
      request("/api/v1/backoffice/deleted-leads/restore", {
        method: "POST",
        body: {
          items: [
            { leadId: studioOk, kind: "studio", teamId: TEAM_ID },
            { leadId: studioFail, kind: "studio", teamId: OTHER_TEAM_ID },
            { leadId: backofficeOk, kind: "backoffice" },
          ],
        },
      }),
    );

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.result.results).toHaveLength(3);
    expect(body.result.restored).toBe(2);
    expect(body.result.failed).toBe(1);
    expect(invalidateRestoredLeadCache.mock.calls).toEqual([[{ leadId: studioOk, teamId: TEAM_ID }]]);
  });

  it("não existe rota de purge no backoffice", () => {
    const purgePath = fileURLToPath(new URL("./[id]/purge/route.ts", import.meta.url));
    expect(existsSync(purgePath)).toBe(false);
  });
});
