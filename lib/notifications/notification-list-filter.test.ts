import { describe, expect, it } from "bun:test"
import { isUrgentNotificationType, parseNotificationListFilter } from "./notification-list-filter"

describe("notification-list-filter", () => {
  it("usa todas quando o filtro não é enviado e recusa valor desconhecido", () => {
    expect(parseNotificationListFilter(null)).toBe("all")
    expect(parseNotificationListFilter("unread")).toBe("unread")
    expect(parseNotificationListFilter("urgent")).toBe("urgent")
    expect(parseNotificationListFilter("lidas")).toBeNull()
    expect(parseNotificationListFilter("")).toBeNull()
  })

  it("trata como urgente só o que pede ação", () => {
    expect(isUrgentNotificationType("LEAD_PROPOSAL_PENDING")).toBe(true)
    expect(isUrgentNotificationType("GOOGLE_CONNECTION_BROKEN")).toBe(true)
    expect(isUrgentNotificationType("EMAIL_CAMPAIGN_DISPATCH_FAILED")).toBe(true)
    expect(isUrgentNotificationType("WEBHOOK_AUTO_PAUSED")).toBe(true)
    expect(isUrgentNotificationType("STUDIO_DOMAIN_DNS_ACTION_REQUIRED")).toBe(true)
    expect(isUrgentNotificationType("STUDIO_DOMAIN_DNS_RECOVERED")).toBe(false)
    expect(isUrgentNotificationType("TEAM_MEMBER_ADDED")).toBe(false)
  })
})
