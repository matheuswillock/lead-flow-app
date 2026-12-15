import { randomUUID } from "node:crypto"
import { expect, test } from "@playwright/test"
import { WHATS_NEW_VERSION } from "../../../components/whats-new-modal"
import { injectE2eAuthCookie } from "../../fixtures/auth"
import { disconnectPrisma, findE2eMasterProfile, getPrisma } from "../../support/db"
import { E2E_MASTER_SUPABASE_ID } from "../../support/e2e-ids"
import { runResponsiveChecks } from "../../support/responsive"

test.describe("app/[supabaseId]/notifications", () => {
  test.setTimeout(180_000)

  const suffix = randomUUID().slice(0, 8)
  const createdIds: string[] = []

  test.beforeAll(async () => {
    const master = await findE2eMasterProfile()
    if (!master?.activeTeamId) {
      throw new Error("[e2e] master sem time ativo; rode db:seed:e2e")
    }

    const prisma = getPrisma()
    const baseTime = Date.now()
    const records = await Promise.all(
      Array.from({ length: 12 }, (_, index) =>
        prisma.notification.create({
          data: {
            recipientProfileId: master.id,
            teamId: master.activeTeamId!,
            type: index === 0 ? "MEETING_FOLLOW_UP_DIGEST" : "TEAM_MEMBER_ADDED",
            message:
              index === 0
                ? `Reunião com Lead E2E ${suffix} aguarda confirmação. Marque como realizada ou no-show.`
                : `Notificação E2E ${suffix} #${index + 1}`,
            metadata:
              index === 0
                ? {
                    leadId: `e2e-lead-${suffix}`,
                    leadCode: `E2E-${suffix}`,
                    leadName: `Lead E2E ${suffix}`,
                    leadCount: 1,
                    role: "closer",
                  }
                : undefined,
            isRead: false,
            createdAt: new Date(baseTime - index * 60_000),
          },
          select: { id: true },
        })
      )
    )
    createdIds.push(...records.map((record) => record.id))
  })

  test.afterAll(async () => {
    if (createdIds.length > 0) {
      await getPrisma()
        .notification.deleteMany({ where: { id: { in: createdIds } } })
        .catch(() => null)
    }
    await disconnectPrisma()
  })

  test("renderiza lista paginada, permite alterar itens por página, abrir lead, marcar selecionadas como vistas e apagar", async ({
    context,
    page,
  }) => {
    await injectE2eAuthCookie(context)
    await context.addInitScript(
      ({ supabaseId, version }: { supabaseId: string; version: string }) => {
        window.localStorage.setItem(`whats-new:seen:${version}:${supabaseId}`, "true")
      },
      { supabaseId: E2E_MASTER_SUPABASE_ID, version: WHATS_NEW_VERSION }
    )

    await page.goto(`/${E2E_MASTER_SUPABASE_ID}/notifications`)
    await expect(page.getByRole("heading", { name: "Notificações", level: 1 })).toBeVisible({
      timeout: 30_000,
    })

    // Verifica link direto do lead na notificação de reunião aguardando confirmação
    const followUpRow = page.locator("tr", {
      hasText: `Reunião com Lead E2E ${suffix}`,
    })
    await expect(followUpRow).toBeVisible()
    await expect(followUpRow.getByRole("link", { name: /Abrir lead/i })).toHaveAttribute(
      "href",
      `/${E2E_MASTER_SUPABASE_ID}/crm?leadCode=E2E-${suffix}`
    )

    // Altera quantidade de itens por página para 10 e navega para página 2
    await page.getByRole("combobox", { name: "Itens por página" }).click()
    await page.getByRole("option", { name: "10", exact: true }).click()
    await expect(page.getByText(/Página 1 de \d+/)).toBeVisible()
    await page.getByRole("button", { name: "Próxima página" }).click()
    await expect(page.getByText(/Página 2 de \d+/)).toBeVisible()
    await page.getByRole("button", { name: "Página anterior" }).click()
    await expect(page.getByText(/Página 1 de \d+/)).toBeVisible()

    // Seleciona e marca como vista
    await followUpRow.getByRole("checkbox").click()
    await page.getByRole("button", { name: "Marcar como vistas" }).click()
    await expect(followUpRow.locator('[aria-label="Não vista"]')).toHaveCount(0)

    // Seleciona e apaga com confirmação
    await followUpRow.getByRole("checkbox").click()
    await page.getByRole("button", { name: "Apagar selecionadas" }).click()
    await expect(page.getByText("Apagar notificações selecionadas?")).toBeVisible()
    await page.getByRole("button", { name: "Apagar", exact: true }).click()
    await expect(followUpRow).toHaveCount(0)

    await runResponsiveChecks(page)
  })
})
