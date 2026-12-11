import { describe, expect, it } from "bun:test"
import { ACCEPTED_LEGAL_DOCUMENTS } from "@/lib/legal/terms-acceptance"
import { buildMasterAcceptances } from "./masterAcceptances"

describe("buildMasterAcceptances", () => {
  it("lista aceites de renovação e de ações pendentes, do mais recente ao mais antigo", () => {
    const items = buildMasterAcceptances(
      [{ id: "pay-1", termsAcceptedAt: new Date("2026-11-23T12:00:00.000Z"), termsVersion: "2026-08-27" }],
      [
        {
          id: "act-1",
          actionType: "update_subscription_credits",
          payload: { termsAcceptedAt: "2026-12-01T09:00:00.000Z", termsVersion: "2026-08-27" },
        },
      ],
    )

    expect(items.map((item) => item.id)).toEqual(["act-1", "pay-1"])
    expect(items[0]).toEqual({
      id: "act-1",
      source: "pending_action",
      actionType: "update_subscription_credits",
      acceptedAt: "2026-12-01T09:00:00.000Z",
      version: "2026-08-27",
      documents: [...ACCEPTED_LEGAL_DOCUMENTS],
    })
    expect(items[1]).toMatchObject({ source: "renewal", acceptedAt: "2026-11-23T12:00:00.000Z" })
  })

  it("ignora ações sem aceite e marca versão ausente como não informada", () => {
    const items = buildMasterAcceptances(
      [{ id: "pay-2", termsAcceptedAt: null, termsVersion: null }],
      [
        { id: "act-2", actionType: "create_team", payload: { teamName: "Time" } },
        { id: "act-3", actionType: "create_team", payload: { termsAcceptedAt: "2026-12-02T09:00:00.000Z" } },
      ],
    )

    expect(items).toHaveLength(1)
    expect(items[0]).toMatchObject({ id: "act-3", version: "não informada" })
  })
})
