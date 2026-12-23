import { beforeEach, describe, expect, it, mock } from "bun:test";
import { NextRequest, NextResponse, after } from "next/server";
import { Output } from "@/lib/output";

// RED: a rota ainda responde 400 (Output invalido) para qualquer falha de
// DELETE. O contrato pede 429 + Retry-After + mensagem quando o use case
// informa pausa. O formato do `result` do Output de pausa e uma escolha
// registrada no relatorio; o teste so fixa o contrato HTTP.

mock.module("next/server", () => ({
  NextRequest,
  NextResponse,
  after,
  connection: mock(async () => undefined),
}));

mock.module("server-only", () => ({}));

type TeamAccessResult =
  | { access: Record<string, unknown>; error?: never; status?: never }
  | { access?: never; error: Output; status: number };

let teamAccessResult: TeamAccessResult;

const realRoles = await import("@/lib/roles");

mock.module("@/app/api/v1/utils/teamAccess", () => ({
  getTeamAccess: mock(async () => teamAccessResult),
  hasLeadActivityAccess: (teamMember: { role: string; functions: string[] }) =>
    realRoles.isManagerLikeRole(teamMember.role) ||
    teamMember.functions?.includes("SDR") ||
    teamMember.functions?.includes("CLOSER"),
  isManagerOrMaster: (access: { isMaster: boolean; teamMember: { role: string } }) =>
    access.isMaster || realRoles.isManagerLikeRole(access.teamMember.role),
}));

// Pausa de 15 min iniciada em 12:05 (Brasilia), instante 15:05Z. Restam 840 s.
const PAUSED_UNTIL = new Date("2026-12-22T15:05:00.000Z");
const PAUSE_MESSAGE =
  "Exclusão de leads pausada até 12:05: o time excluiu 5 leads em 5 minutos.";

const deleteLeadMock = mock(
  async (_supabaseId: string, _leadId: string) =>
    new Output(true, [], [], { id: "lead-1" }),
);

mock.module("@/app/api/useCases/leads/leadUseCaseInstance", () => ({
  leadUseCase: {
    getLeadById: mock(async () => new Output(true, [], [], { id: "lead-1" })),
    deleteLead: deleteLeadMock,
    updateLead: mock(async () => new Output(true, [], [], { id: "lead-1" })),
    enrichLeadRazaoSocial: mock(async () => undefined),
  },
}));

mock.module("@/app/api/useCases/leads/AuthorizeLeadAccessUseCase", () => ({
  authorizeLeadAccessUseCase: {
    execute: mock(
      async () => new Output(true, [], [], { id: "lead-1", teamId: "team-1", status: "scheduled" }),
    ),
  },
  LEAD_NOT_FOUND_MESSAGE: "Lead não encontrado ou sem permissão no seu time.",
}));

mock.module("@/lib/cache/invalidation", () => ({
  invalidateLeadCache: mock(() => undefined),
  invalidateLeadFullCache: mock(() => undefined),
}));

const { DELETE } = await import("./route");

function makeRequest() {
  return new NextRequest("http://localhost/api/v1/leads/lead-1", { method: "DELETE" });
}

const params = Promise.resolve({ id: "lead-1" });

function grantManager() {
  teamAccessResult = {
    access: {
      supabaseId: "sup-1",
      teamId: "team-1",
      profileId: "profile-1",
      managerId: "master-1",
      isMaster: false,
      teamMember: { role: "manager", functions: [] },
    },
  };
}

function pausedOutput() {
  return new Output(false, [], [PAUSE_MESSAGE], {
    status: "paused",
    pausedUntil: PAUSED_UNTIL,
    retryAfterSeconds: 840,
  });
}

beforeEach(() => {
  deleteLeadMock.mockClear();
});

describe("DELETE durante a pausa de exclusao em serie", () => {
  it("responde 429 com Retry-After e a mensagem do contrato", async () => {
    grantManager();
    deleteLeadMock.mockImplementationOnce(async () => pausedOutput());

    const response = await DELETE(makeRequest(), { params });
    const body = await response.json();

    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBe("840");
    expect(body.errorMessages).toEqual([PAUSE_MESSAGE]);
  });
});
