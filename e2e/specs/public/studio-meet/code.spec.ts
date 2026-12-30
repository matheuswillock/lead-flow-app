import { randomUUID } from "node:crypto"
import { mkdirSync } from "node:fs"
import { expect, test } from "@playwright/test"
import { disconnectPrisma, findE2eMasterProfile, getPrisma } from "../../../support/db"
import { runResponsiveChecks } from "../../../support/responsive"

test.describe("app/studio-meet/[code]", () => {
  test.setTimeout(90_000)

  const roomCode = `cs-e2e-${randomUUID().slice(0, 4)}`
  let createdRoomId: string | null = null

  test.beforeAll(async () => {
    const prisma = getPrisma()
    const master = await findE2eMasterProfile()
    const team = await prisma.team.findFirst({
      where: { masterId: master.id },
      select: { id: true },
    })
    if (!team) {
      throw new Error("Time E2E não encontrado para criar sala pública Studio Meet.")
    }

    const now = new Date()
    const room = await prisma.studioMeetRoom.create({
      data: {
        teamId: team.id,
        organizerProfileId: master.id,
        code: roomCode,
        title: "Apresentação E2E Corretor Studio",
        status: "scheduled",
        startsAt: now,
        endsAt: new Date(now.getTime() + 30 * 60_000),
        durationMinutes: 30,
        maxParticipants: 15,
      },
      select: { id: true },
    })
    createdRoomId = room.id
  })

  test.afterAll(async () => {
    if (createdRoomId) {
      const prisma = getPrisma()
      await prisma.studioMeetRoom.deleteMany({ where: { id: createdRoomId } }).catch(() => {})
    }
    await disconnectPrisma()
  })

  test("exibe pré-sala pública válida, captura prints e valida sala inexistente", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto(`/studio-meet/${roomCode}`)
    await expect(page.getByText(/Corretor Studio Meet/i)).toBeVisible({ timeout: 30_000 })
    await expect(page.getByText(/Apresentação E2E Corretor Studio/i)).toBeVisible()
    await expect(page.getByLabel("Seu nome")).toBeVisible()

    mkdirSync("test-results/visual-audit", { recursive: true })
    await page.screenshot({ path: "test-results/visual-audit/public-studio-meet-1440.png", fullPage: true })

    await page.setViewportSize({ width: 375, height: 812 })
    await page.screenshot({ path: "test-results/visual-audit/public-studio-meet-375.png", fullPage: true })

    await runResponsiveChecks(page)

    await page.goto("/studio-meet/cs-0000-0000")
    await expect(page.getByText(/Sala não encontrada/i)).toBeVisible()
  })

  test("renderiza o palco da sala de reunião (desktop e mobile) e captura prints", async ({
    page,
  }) => {
    await page.route(`**/api/q/public/studio-meet/${roomCode}/join`, async (route) => {
      if (route.request().method() === "POST") {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            isValid: true,
            successMessages: [],
            errorMessages: [],
            result: {
              token: "e2e-mock-token",
              serverUrl: "wss://mock.livekit.local",
              role: "guest",
              identity: "guest:e2e123",
              room: {
                code: roomCode,
                title: "Apresentação E2E Corretor Studio",
                status: "live",
                startsAt: new Date().toISOString(),
                endsAt: new Date(Date.now() + 30 * 60_000).toISOString(),
              },
            },
          }),
        })
        return
      }
      await route.continue()
    })

    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto(`/studio-meet/${roomCode}`)
    await page.getByLabel("Seu nome").fill("Maria Silva")
    await page.getByRole("button", { name: "Pedir para participar" }).click()

    await expect(page.getByText("Apresentação E2E Corretor Studio")).toBeVisible({ timeout: 30_000 })
    const openChatBtn = page.getByRole("button", { name: "Abrir chat" })
    await expect(openChatBtn).toBeVisible()

    // Simula mensagens chegando enquanto o chat está minimizado -> badge contador + pulse
    await page.evaluate(() => {
      window.dispatchEvent(
        new CustomEvent("studio-meet:chat-message", {
          detail: {
            id: "msg-1",
            senderIdentity: "member:closer-1",
            senderName: "Lucas Closer",
            avatarUrl: "/corretor-studio-icon.svg",
            message: "Olá Maria! Já estou na sala, pode entrar quando quiser.",
            timestamp: Date.now() - 30_000,
            isLocal: false,
          },
        }),
      )
      window.dispatchEvent(
        new CustomEvent("studio-meet:chat-message", {
          detail: {
            id: "msg-2",
            senderIdentity: "member:closer-1",
            senderName: "Lucas Closer",
            avatarUrl: "/corretor-studio-icon.svg",
            message: "Vou compartilhar a apresentação do plano em seguida.",
            timestamp: Date.now() - 10_000,
            isLocal: false,
          },
        }),
      )
    })

    const unreadBadge = page.getByTestId("studio-meet-unread-badge")
    await expect(unreadBadge).toHaveText("2")
    await expect(openChatBtn).toHaveClass(/animate-pulse/)

    mkdirSync("test-results/visual-audit", { recursive: true })
    await page.screenshot({ path: "test-results/visual-audit/room-stage-unread-1440.png", fullPage: true })

    await openChatBtn.click()
    await expect(page.getByText("Mensagens na chamada")).toBeVisible()
    await expect(unreadBadge).toHaveCount(0)

    await page.getByPlaceholder("Enviar uma mensagem").fill("Perfeito, já estou vendo aqui!")
    await page.getByRole("button", { name: "Enviar mensagem" }).click()
    await expect(page.getByText("Perfeito, já estou vendo aqui!")).toBeVisible()

    await page.getByRole("button", { name: "Reagir à mensagem de Lucas Closer" }).first().click()
    await page.getByRole("button", { name: "👍" }).click()
    await expect(page.getByRole("button", { name: /👍\s*1/ })).toBeVisible()

    await page.screenshot({ path: "test-results/visual-audit/room-stage-chat-reactions-1440.png", fullPage: true })

    await page.setViewportSize({ width: 375, height: 812 })
    await page.screenshot({ path: "test-results/visual-audit/room-stage-chat-reactions-375.png", fullPage: true })

    await page.getByRole("button", { name: "Minimizar painel" }).click()
    await expect(page.getByText("Mensagens na chamada")).toBeHidden()
  })
})
