import { describe, expect, it } from "bun:test"
import {
  ThreeCPlusDialerProvider,
  type DialerFetchLike,
} from "./ThreeCPlusDialerProvider"
import { DialerRateLimitGate } from "@/lib/dialer-provider/rate-limit-gate"

const account = {
  providerKey: "threecplus",
  subdomain: "minhaempresa",
  sipDomain: "minhaempresa.3c.plus",
  sipWssUrl: null,
  masterToken: "3cs_master_token_test_123456",
}

const runtimeCreds = {
  providerKey: "threecplus",
  subdomain: "minhaempresa",
  externalTeamId: 100,
  supervisorToken: "3cs_supervisor_token_123456",
  agentServiceToken: "3cs_agent_token_123456",
}

describe("ThreeCPlusDialerProvider", () => {
  it("uses Bearer auth and parses CSV webhook events and allows_manual campaigns", async () => {
    const calls: Array<{ url: string; headers: Headers }> = []
    const fetchMock: DialerFetchLike = async (input, init) => {
      const headers = new Headers(init?.headers)
      calls.push({ url: String(input), headers })
      if (String(input).includes("/webhook_events")) {
        return new Response(
          JSON.stringify({
            data: [
              {
                id: 7,
                url: "https://studio.example/wh",
                active: false,
                events: "call-was-connected,call-history-was-created",
              },
            ],
          }),
          { status: 200 },
        )
      }
      return new Response(
        JSON.stringify({
          data: [
            {
              id: 500,
              name: "Campanha A",
              allows_manual: true,
              exit_manual_mode: false,
              call_mode: "manual",
              paused: false,
              is_on_active_time: true,
              is_predictive: false,
              acw_timeout: 30,
            },
          ],
        }),
        { status: 200 },
      )
    }

    const provider = new ThreeCPlusDialerProvider({ fetchImpl: fetchMock, sleepFn: async () => {} })
    const hooks = await provider.listWebhooks(account)
    const campaigns = await provider.listCampaigns(runtimeCreds)

    expect(calls[0]?.headers.get("authorization")).toBe(`Bearer ${account.masterToken}`)
    expect(calls[1]?.headers.get("authorization")).toBe(`Bearer ${runtimeCreds.supervisorToken}`)
    expect(hooks[0]?.events).toEqual(["call-was-connected", "call-history-was-created"])
    expect(hooks[0]?.active).toBe(false)
    expect(campaigns[0]?.allowsManual).toBe(true)
  })

  it("injects X-Agent-Id header on operator calls and reads real telephony_id/extension_password", async () => {
    const seenHeaders: Headers[] = []
    const fetchMock: DialerFetchLike = async (input, init) => {
      seenHeaders.push(new Headers(init?.headers))
      if (String(input).includes("/users/42")) {
        return new Response(
          JSON.stringify({
            data: {
              id: 42,
              name: "Operador",
              active: 1,
              telephony_id: "9001",
              extension: { extension_number: "1001" },
              extension_password: "secretPass",
              settings: { web_extension: true },
              role: { name: "agent" },
            },
          }),
          { status: 200 },
        )
      }
      return new Response(null, { status: 204 })
    }

    const provider = new ThreeCPlusDialerProvider({ fetchImpl: fetchMock, sleepFn: async () => {} })
    const user = await provider.getExternalUser(account, 42)
    await provider.executeAgentAction({
      credentials: runtimeCreds,
      externalAgentId: 42,
      request: { method: "POST", path: "agent/login", body: { campaign: 10, mode: "manual" } },
    })

    expect(user.telephonyId).toBe("9001")
    expect(user.extensionPassword).toBe("secretPass")
    expect(seenHeaders[1]?.get("authorization")).toBe(`Bearer ${runtimeCreds.agentServiceToken}`)
    expect(seenHeaders[1]?.get("x-agent-id")).toBe("42")
  })

  it("retries 429 honoring Retry-After and records cooldown in gate, but never retries 4xx", async () => {
    let cooldownRecorded = 0
    const gate = new DialerRateLimitGate({
      consumeWindow: async () => ({ allowed: true, retryAfterSeconds: 10 }),
      setCooldown: async (_k, secs) => {
        cooldownRecorded = secs
      },
      getCooldownRemainingSeconds: async () => 0,
    })

    let attempts429 = 0
    const provider429 = new ThreeCPlusDialerProvider({
      rateLimitGate: gate,
      sleepFn: async () => {},
      fetchImpl: async () => {
        attempts429 += 1
        if (attempts429 === 1) {
          return new Response(JSON.stringify({ detail: "rate limit" }), {
            status: 429,
            headers: { "Retry-After": "3" },
          })
        }
        return new Response(JSON.stringify({ data: { company: { domain: "minhaempresa" } } }), {
          status: 200,
        })
      },
    })

    const health = await provider429.checkAccountHealth(account)
    expect(health.ok).toBe(true)
    expect(attempts429).toBe(2)
    expect(cooldownRecorded).toBe(3)

    let attempts400 = 0
    const provider400 = new ThreeCPlusDialerProvider({
      sleepFn: async () => {},
      fetchImpl: async () => {
        attempts400 += 1
        return new Response(JSON.stringify({ detail: "bad payload" }), { status: 400 })
      },
    })
    await expect(provider400.checkAccountHealth(account)).rejects.toMatchObject({ status: 400 })
    expect(attempts400).toBe(1)
  })

  it("builds JsSIP registration config using telephonyId (Fase 0 contract)", () => {
    const provider = new ThreeCPlusDialerProvider()
    const config = provider.buildSipRegistrationConfig({
      sipDomain: "minhaempresa.3c.plus",
      sipWssUrl: null,
      telephonyId: "9001",
      extensionNumber: "1001",
      extensionPassword: "pw",
    })

    expect(config).toEqual({
      wssUrl: "wss://vox-socket.3c.plus:4443",
      sipUri: "sip:9001@minhaempresa.3c.plus",
      telephonyId: "9001",
      extensionNumber: "1001",
      extensionPassword: "pw",
      registerExpiresSeconds: 30,
      sessionTimers: false,
      noAnswerTimeoutSeconds: 60,
      iceServers: [],
    })
  })
})
