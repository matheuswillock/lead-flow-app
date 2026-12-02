import { beforeEach, describe, expect, it, mock } from "bun:test";
import { NextRequest, NextResponse } from "next/server";
import { Output } from "@/lib/output";

mock.module("next/server", () => ({
  NextRequest,
  NextResponse,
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
}));

const listByLeadMock = mock(async (_teamId: string, _leadId: string) =>
  new Output(true, [], [], [{ id: "quote-1", shareToken: "tok-1" }])
);

mock.module("@/app/api/useCases/planSimulator/PlanQuoteUseCase", () => ({
  PLAN_QUOTE_MESSAGES: {
    LEAD_NOT_FOUND: "Lead não encontrado neste time.",
  },
  PlanQuoteUseCase: class {
    listByLead = listByLeadMock;
  },
}));

const { GET } = await import("./route");

function makeRequest() {
  return new NextRequest("http://localhost/api/v1/leads/lead-1/quotes", { method: "GET" });
}

const params = Promise.resolve({ id: "lead-1" });

function grantAccess(teamMember: { role: string; functions: string[] }) {
  teamAccessResult = {
    access: {
      supabaseId: "sup-1",
      teamId: "team-1",
      profileId: "profile-1",
      managerId: "master-1",
      isMaster: false,
      teamMember,
    },
  };
}

beforeEach(() => {
  listByLeadMock.mockClear();
});

describe("GET /api/v1/leads/[id]/quotes — controle de acesso", () => {
  it("retorna 403 quando o membro não é gestor nem possui função SDR ou CLOSER", async () => {
    grantAccess({ role: "operator", functions: [] });

    const response = await GET(makeRequest(), { params });

    expect(response.status).toBe(403);
    expect(listByLeadMock).not.toHaveBeenCalled();
  });

  it("permite listar cotações quando o membro possui função SDR", async () => {
    grantAccess({ role: "operator", functions: ["SDR"] });

    const response = await GET(makeRequest(), { params });

    expect(response.status).toBe(200);
    expect(listByLeadMock).toHaveBeenCalledWith("team-1", "lead-1");
  });

  it("permite listar cotações quando o membro possui função CLOSER", async () => {
    grantAccess({ role: "operator", functions: ["CLOSER"] });

    const response = await GET(makeRequest(), { params });

    expect(response.status).toBe(200);
    expect(listByLeadMock).toHaveBeenCalledWith("team-1", "lead-1");
  });

  it("permite listar cotações quando o membro é manager", async () => {
    grantAccess({ role: "manager", functions: [] });

    const response = await GET(makeRequest(), { params });

    expect(response.status).toBe(200);
    expect(listByLeadMock).toHaveBeenCalledWith("team-1", "lead-1");
  });
});
