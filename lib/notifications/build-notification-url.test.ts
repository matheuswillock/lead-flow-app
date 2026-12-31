import { describe, expect, it } from "bun:test"
import {
  buildNotificationPath,
  hasLeadNotificationLink,
  hasTeamExportDownloadLink,
} from "./build-notification-url"

describe("notificação da exportação do time", () => {
  const href = "/api/q/teams/exports/job-1/download"

  it("TEAM_EXPORT_READY leva direto ao download", () => {
    expect(buildNotificationPath({ supabaseId: "u1", type: "TEAM_EXPORT_READY", metadata: { href } })).toBe(href)
  })

  it("ignora href fora da rota de exportação (não vira redirecionamento aberto)", () => {
    const metadata = { href: "https://evil.test/x" }
    expect(hasTeamExportDownloadLink("TEAM_EXPORT_READY", metadata)).toBe(false)
    expect(buildNotificationPath({ supabaseId: "u1", type: "TEAM_EXPORT_READY", metadata })).toBe("/u1/notifications")
  })

  it("TEAM_EXPORT_FAILED abre a central de notificações", () => {
    expect(buildNotificationPath({ supabaseId: "u1", type: "TEAM_EXPORT_FAILED", metadata: { href } })).toBe(
      "/u1/notifications",
    )
  })
})

describe("MEETING_FOLLOW_UP_DIGEST com link do lead", () => {
  it("direciona direto para o lead no CRM quando há leadCode no metadata", () => {
    const metadata = { leadId: "lead-1", leadCode: "L-1029", leadName: "João Silva" }
    expect(hasLeadNotificationLink("MEETING_FOLLOW_UP_DIGEST", metadata)).toBe(true)
    expect(
      buildNotificationPath({
        supabaseId: "u1",
        type: "MEETING_FOLLOW_UP_DIGEST",
        metadata,
      }),
    ).toBe("/u1/crm?leadCode=L-1029")
  })

  it("mantém fallback para o board em notificações legadas sem leadCode", () => {
    expect(hasLeadNotificationLink("MEETING_FOLLOW_UP_DIGEST", { leadCount: 1 })).toBe(false)
    expect(
      buildNotificationPath({
        supabaseId: "u1",
        type: "MEETING_FOLLOW_UP_DIGEST",
        metadata: { leadCount: 1 },
      }),
    ).toBe("/u1/board")
  })
})

describe("notificação de exclusões em série (LEAD_DELETION_BURST)", () => {
  it("leva para a tela de leads excluídos do time", () => {
    expect(
      buildNotificationPath({
        supabaseId: "u1",
        type: "LEAD_DELETION_BURST",
        metadata: null,
      }),
    ).toBe("/u1/leads-excluidos")
  })
})

