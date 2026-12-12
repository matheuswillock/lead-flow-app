import { expect, test } from "@playwright/test"
import { WHATS_NEW_VERSION } from "../../../components/whats-new-modal"
import { injectE2eAuthCookie } from "../../fixtures/auth"
import { disconnectPrisma, findE2eMasterProfile, getPrisma } from "../../support/db"
import { E2E_MASTER_SUPABASE_ID } from "../../support/e2e-ids"
import { runResponsiveChecks } from "../../support/responsive"

const UNREAD_MESSAGES = ["Novo membro entrou no time E2E", "Reunião com a Maria começa em 15 minutos"]
const READ_MESSAGE = "Exportação do time concluída"

let notificationIds: string[] = []

test.beforeAll(async () => {
  const master = await findE2eMasterProfile()
  if (!master?.activeTeamId) throw new Error("[e2e] master sem time ativo; rode db:seed:e2e")

  const prisma = getPrisma()
  const base = { recipientProfileId: master.id, teamId: master.activeTeamId, type: "TEAM_MEMBER_ADDED" as const }
  const now = Date.now()
  const created = await Promise.all([
    prisma.notification.create({ data: { ...base, message: UNREAD_MESSAGES[0], createdAt: new Date(now - 60_000) } }),
    prisma.notification.create({ data: { ...base, message: UNREAD_MESSAGES[1], createdAt: new Date(now - 120_000) } }),
    prisma.notification.create({
      data: { ...base, message: READ_MESSAGE, isRead: true, readAt: new Date(now), createdAt: new Date(now - 3_600_000) },
    }),
  ])
  notificationIds = created.map((notification) => notification.id)
})

test.afterAll(async () => {
  await getPrisma().notification.deleteMany({ where: { id: { in: notificationIds } } })
  await disconnectPrisma()
})

test.describe("notificações no header", () => {
  test("contador mostra as pendentes, o menu lista as mensagens e marcar como lidas zera o contador", async ({
    context,
    page,
  }, testInfo) => {
    await injectE2eAuthCookie(context)
    await context.addInitScript(
      ({ supabaseId, version }: { supabaseId: string; version: string }) => {
        window.localStorage.setItem(`whats-new:seen:${version}:${supabaseId}`, "true")
      },
      { supabaseId: E2E_MASTER_SUPABASE_ID, version: WHATS_NEW_VERSION },
    )

    await page.goto(`/${E2E_MASTER_SUPABASE_ID}/dashboard`)

    // Locator por CSS: com o menu aberto o Radix esconde o resto da página da árvore de acessibilidade.
    const bell = page.locator('button[aria-label="Notificações"]')
    try {
      await expect(bell).toContainText("2", { timeout: 30_000 })
    } catch (error) {
      // Diagnóstico: lista as não lidas do master que não vêm deste spec (quem as criou desfaz a contagem).
      const master = await findE2eMasterProfile()
      const others = await getPrisma().notification.findMany({
        where: { recipientProfileId: master?.id, isRead: false, id: { notIn: notificationIds } },
        select: { type: true, message: true, teamId: true, createdAt: true },
      })
      throw new Error(`Contador do sino divergente. Não lidas de outras origens: ${JSON.stringify(others)}`, { cause: error })
    }

    await bell.click()
    for (const message of [...UNREAD_MESSAGES, READ_MESSAGE]) {
      await expect(page.getByRole("menuitem", { name: new RegExp(message) })).toBeVisible()
    }
    await expect(page.getByText("Marcar todas como lidas")).toBeEnabled()
    await page.waitForTimeout(400) // deixa a animação de abertura do menu terminar antes do print
    await page.screenshot({
      path: testInfo.outputPath("notificacoes-pendentes.png"),
      clip: { x: 840, y: 0, width: 600, height: 420 },
    })

    await page.getByText("Marcar todas como lidas").click()
    await expect(bell).not.toContainText("2")
    await expect(page.getByText("Marcar todas como lidas")).toBeDisabled()
    await expect
      .poll(async () => getPrisma().notification.count({ where: { id: { in: notificationIds }, isRead: false } }))
      .toBe(0)

    await page.keyboard.press("Escape")
    await runResponsiveChecks(page)
  })
})
