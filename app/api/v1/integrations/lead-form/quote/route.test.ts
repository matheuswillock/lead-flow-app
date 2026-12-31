import { beforeEach, describe, expect, it, mock } from "bun:test";
import { Output } from "@/lib/output";

const createLeadWithQuote = mock(async () => new Output(true, [], [], { token: "tok", leadId: "lead-1" }));
const invalidateLeadCache = mock((_input: { leadId: string; teamId: string }) => {});

mock.module("@/app/api/useCases/integrations/publicLeadQuoteUseCaseInstance", () => ({
  publicLeadQuoteUseCase: { createLeadWithQuote },
}));
mock.module("@/lib/cache/invalidation", () => ({ invalidateLeadCache }));
mock.module("./rateLimit", () => ({ guardPublicQuoteRequest: async () => null, PUBLIC_QUOTE_CREATE_PER_IP_LIMIT: 1 }));

const { NextRequest } = await import("next/server");
const { POST } = await import("./route");

const TEAM = "11111111-1111-4111-8111-111111111111";
const post = () =>
  POST(
    new NextRequest("http://localhost/api/v1/integrations/lead-form/quote", {
      method: "POST",
      body: JSON.stringify({
        teamId: TEAM,
        assignedTo: "22222222-2222-4222-8222-222222222222",
        contact: { name: "Maria Souza", phone: "11987654321" },
        answers: { mode: "new_plan", uf: "SP", ages: [34] },
      }),
    }),
  );

beforeEach(() => invalidateLeadCache.mockClear());

describe("POST /integrations/lead-form/quote", () => {
  it("devolve só o token e invalida o cache do lead", async () => {
    const response = await post();
    expect(response.status).toBe(201);
    expect((await response.json()).result).toEqual({ token: "tok" });
    expect(invalidateLeadCache).toHaveBeenCalledWith({ leadId: "lead-1", teamId: TEAM });
  });

  it("lead salvo sem cotação: invalida o cache e não expõe o lead", async () => {
    createLeadWithQuote.mockImplementationOnce(async () => new Output(false, [], ["falhou"], { leadId: "lead-1" }));
    const response = await post();
    expect(response.status).toBeGreaterThanOrEqual(400);
    expect((await response.json()).result).toBeNull();
    expect(invalidateLeadCache).toHaveBeenCalledWith({ leadId: "lead-1", teamId: TEAM });
  });
});
