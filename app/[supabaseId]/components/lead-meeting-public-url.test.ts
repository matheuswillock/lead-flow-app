import { afterEach, describe, expect, test } from "bun:test";
import { getLeadMeetingPublicUrl } from "./lead-meeting-public-url";

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe("getLeadMeetingPublicUrl", () => {
  test("obtains the public meeting URL for the lead using its team scope", async () => {
    let request: { input: RequestInfo | URL; init?: RequestInit } | undefined;
    const fetchStub = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
      request = { input, init };
      return new Response(JSON.stringify({
        isValid: true,
        result: { publicUrl: "https://app.example.test/meet/opaque/lead", expiresAt: "2026-12-18T20:00:00Z" },
      }), { status: 200 });
    };
    globalThis.fetch = fetchStub as typeof fetch;

    const url = await getLeadMeetingPublicUrl({
      leadId: "lead-1",
      supabaseId: "user-1",
      teamId: "team-1",
    });

    expect(url).toBe("https://app.example.test/meet/opaque/lead");
    expect(request?.input).toContain("/leads/lead-1/schedule/share");
    expect(request?.init?.headers).toMatchObject({
      "x-supabase-user-id": "user-1",
      "x-team-id": "team-1",
    });
  });

  test("fails with the API message when no public URL is returned", async () => {
    const fetchStub = async (_input: RequestInfo | URL, _init?: RequestInit): Promise<Response> =>
      new Response(JSON.stringify({
        isValid: false,
        errorMessages: ["Agendamento não encontrado."],
      }), { status: 404 });
    globalThis.fetch = fetchStub as typeof fetch;

    await expect(getLeadMeetingPublicUrl({
      leadId: "lead-1",
      supabaseId: "user-1",
      teamId: "team-1",
    })).rejects.toThrow("Agendamento não encontrado.");
  });
});
