import { beforeEach, describe, expect, it, mock } from "bun:test";
import { Output } from "@/lib/output";

const TEAM_ID = "11111111-1111-4111-8111-111111111111";
const LEAD_ID = "22222222-2222-4222-8222-222222222222";
const LEAD_CODE = "T12069R";
const PAUSED_UNTIL = new Date("2026-12-22T15:05:00.000Z");
const PAUSE_MESSAGE = "Exclusão de leads pausada até 12:05: o time excluiu 5 leads em 5 minutos.";

const teamAccess = {
  supabaseId: "sup-1",
  teamId: TEAM_ID,
  profileId: "profile-1",
  teamMember: { role: "manager", functions: [] },
};

const deleteLeadMock = mock(
  async (_supabaseId: string, _leadId: string, _options: unknown) =>
    new Output(true, ["Lead excluído com sucesso."], [], { status: "deleted", purgeAfter: null, series: null }),
);
const auditCreateMock = mock(async (_entry: unknown) => ({ id: "audit-1" }));
const invalidateCalendarMock = mock((_input: unknown) => undefined);

mock.module("@/app/api/useCases/leads/leadUseCaseInstance", () => ({
  leadUseCase: {
    getLeadById: mock(
      async () =>
        new Output(true, [], [], {
          id: LEAD_ID,
          teamId: TEAM_ID,
          leadCode: LEAD_CODE,
          name: "Fulano",
          status: "new_opportunity",
        }),
    ),
    deleteLead: deleteLeadMock,
  },
}));

mock.module("@/app/api/useCases/leads/AuthorizeLeadAccessUseCase", () => ({
  authorizeLeadAccessUseCase: {
    execute: mock(async () => new Output(true, [], [], null)),
  },
}));

mock.module("@/app/api/v1/utils/teamAccess", () => ({
  hasLeadActivityAccess: () => true,
}));

mock.module("@/lib/mcp/auth/getMcpAccess", () => ({
  checkMcpToolPermission: () => ({ allowed: true }),
  resolveMcpTeamContext: () => ({ ok: true, team: { teamAccess } }),
}));

mock.module("@/app/api/infra/data/repositories/audit/AuditLogRepository", () => ({
  AuditLogRepository: class {
    create = auditCreateMock;
  },
}));

mock.module("@/lib/cache/invalidation", () => ({
  invalidateTeamCalendarCache: invalidateCalendarMock,
}));

const { registerCrmTools } = await import("./crm");

type ToolResponse = { content: Array<{ text: string }>; isError?: boolean };
type ToolHandler = (args: Record<string, unknown>) => Promise<ToolResponse>;

const handlers = new Map<string, ToolHandler>();
const fakeServer = {
  registerTool: (name: string, _config: unknown, handler: ToolHandler) => {
    handlers.set(name, handler);
  },
};
registerCrmTools(fakeServer as never, { grantId: "grant-1", clientId: "client-1" } as never);

const deleteLeadTool = handlers.get("studio_delete_lead");
if (!deleteLeadTool) throw new Error("studio_delete_lead não foi registrada");

function auditEntry(call: number): { metadata: Record<string, unknown> } {
  return auditCreateMock.mock.calls[call]?.[0] as { metadata: Record<string, unknown> };
}

beforeEach(() => {
  deleteLeadMock.mockClear();
  auditCreateMock.mockClear();
  invalidateCalendarMock.mockClear();
});

describe("studio_delete_lead (handler MCP)", () => {
  it("sucesso: chama o use case como MCP com time e motivo, e devolve a data da purga", async () => {
    const purgeAfter = new Date("2027-01-21T12:00:00.000Z");
    deleteLeadMock.mockImplementationOnce(async () =>
      new Output(true, ["Lead excluído com sucesso."], [], { status: "deleted", purgeAfter, series: null }),
    );

    const response = await deleteLeadTool({
      teamId: TEAM_ID,
      leadId: LEAD_ID,
      confirmLeadCode: LEAD_CODE,
      reason: "duplicado confirmado",
    });

    expect(response.isError).toBeUndefined();
    expect(deleteLeadMock).toHaveBeenCalledWith("sup-1", LEAD_ID, {
      source: "mcp",
      teamId: TEAM_ID,
      reason: "duplicado confirmado",
    });
    const payload = JSON.parse(response.content[0]?.text ?? "{}");
    expect(payload).toMatchObject({ deleted: true, leadId: LEAD_ID });
    expect(payload.purgeAfter).toBe(purgeAfter.toISOString());
    expect(auditCreateMock).toHaveBeenCalledTimes(1);
    expect(auditEntry(0).metadata).toMatchObject({ outcome: "authorized", reason: "duplicado confirmado" });
  });

  it("pausa: devolve a mensagem da API como erro e registra a falha na auditoria", async () => {
    deleteLeadMock.mockImplementationOnce(async () =>
      new Output(false, [], [PAUSE_MESSAGE], { status: "paused", pausedUntil: PAUSED_UNTIL, retryAfterSeconds: 840 }),
    );

    const response = await deleteLeadTool({ teamId: TEAM_ID, leadId: LEAD_ID, confirmLeadCode: LEAD_CODE });

    expect(response.isError).toBe(true);
    expect(response.content[0]?.text).toBe(PAUSE_MESSAGE);
    expect(auditCreateMock).toHaveBeenCalledTimes(2);
    expect(auditEntry(1).metadata).toMatchObject({ outcome: "failed", error: PAUSE_MESSAGE });
  });

  it("código de confirmação errado: recusa sem chamar a exclusão nem gravar auditoria", async () => {
    const response = await deleteLeadTool({ teamId: TEAM_ID, leadId: LEAD_ID, confirmLeadCode: "OUTRO" });

    expect(response.isError).toBe(true);
    expect(response.content[0]?.text).toContain("Confirmação inválida");
    expect(deleteLeadMock).not.toHaveBeenCalled();
    expect(auditCreateMock).not.toHaveBeenCalled();
  });
});
