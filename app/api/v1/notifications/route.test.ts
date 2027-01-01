import { beforeEach, describe, expect, it, mock } from "bun:test"
import * as nextServer from "next/server"
import { Output } from "@/lib/output"

const ok = () => mock(async (_input: unknown) => new Output(true, [], [], { markedCount: 1 }))
const listNotifications = ok()
const markAllAsRead = ok()
const markSelectedAsRead = ok()
const markSelectedAsUnread = ok()

const { NextRequest } = nextServer

mock.module("next/server", () => ({ ...nextServer, connection: async () => undefined }))
mock.module("@/app/api/v1/utils/teamAccess", () => ({
  getTeamAccess: async () => ({ access: { profileId: "prof-1" } }),
}))
mock.module("@/app/api/useCases/notifications/NotificationUseCase", () => ({
  notificationUseCase: { listNotifications, markAllAsRead, markSelectedAsRead, markSelectedAsUnread },
}))

const { GET, PATCH } = await import("./route")

const url = "http://localhost/api/v1/notifications"
const patch = (body?: unknown) =>
  PATCH(new NextRequest(url, { method: "PATCH", body: body === undefined ? undefined : JSON.stringify(body) }))

beforeEach(() => {
  for (const fn of [listNotifications, markAllAsRead, markSelectedAsRead, markSelectedAsUnread]) fn.mockClear()
})

describe("PATCH /api/v1/notifications", () => {
  it("mantém o contrato antigo: sem corpo marca todas e só com ids marca as selecionadas", async () => {
    expect((await patch()).status).toBe(200)
    expect(markAllAsRead).toHaveBeenCalledTimes(1)

    await patch({ notificationIds: ["n1"] })
    expect(markSelectedAsRead).toHaveBeenCalledWith({ recipientProfileId: "prof-1", notificationIds: ["n1"] })
  })

  it("isRead false volta as selecionadas para não vistas, sempre no nome de quem pediu", async () => {
    await patch({ notificationIds: ["n1"], isRead: false })

    expect(markSelectedAsUnread).toHaveBeenCalledWith({ recipientProfileId: "prof-1", notificationIds: ["n1"] })
    expect(markSelectedAsRead).not.toHaveBeenCalled()
  })

  it("isRead false sem ids é recusado e nunca marca todas como vistas", async () => {
    expect((await patch({ isRead: false })).status).toBe(400)
    expect((await patch({ notificationIds: ["n1"], isRead: "nao" })).status).toBe(400)

    expect(markAllAsRead).not.toHaveBeenCalled()
    expect(markSelectedAsRead).not.toHaveBeenCalled()
  })
})

describe("GET /api/v1/notifications", () => {
  it("repassa o filtro, usa todas por padrão e recusa filtro desconhecido", async () => {
    await GET(new NextRequest(`${url}?limit=20&filter=urgent`))
    expect(listNotifications).toHaveBeenLastCalledWith({
      recipientProfileId: "prof-1",
      limit: 20,
      offset: 0,
      filter: "urgent",
    })

    await GET(new NextRequest(url))
    expect(listNotifications).toHaveBeenLastCalledWith(expect.objectContaining({ filter: "all" }))

    listNotifications.mockClear()
    expect((await GET(new NextRequest(`${url}?filter=lidas`))).status).toBe(400)
    expect(listNotifications).not.toHaveBeenCalled()
  })
})
