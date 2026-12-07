import { randomUUID } from "node:crypto"
import { expect, test } from "@playwright/test"
import { injectE2eAuthCookie } from "../../fixtures/auth"
import { disconnectPrisma, getPrisma } from "../../support/db"
import { runResponsiveChecks } from "../../support/responsive"

const webhookUrl = "https://hooks.exemplo.test/compra-confirmada"

test.describe("backoffice notificador de compras confirmadas", () => {
  let backofficeProfileId: string | null = null
  let backofficeSupabaseId = ""
  let backofficeEmail = ""

  test.beforeAll(async () => {
    const prisma = getPrisma()
    backofficeSupabaseId = randomUUID()
    backofficeEmail = `e2e.backoffice.notifier.${randomUUID().slice(0, 8)}@corretorstudio.test`
    const profile = await prisma.profile.create({
      data: {
        supabaseId: backofficeSupabaseId,
        email: backofficeEmail,
        fullName: "E2E Backoffice Notifier",
        role: "backoffice",
        isMaster: false,
      },
      select: { id: true, email: true },
    })
    backofficeProfileId = profile.id

    await prisma.backofficeUser.create({
      data: {
        profileId: profile.id,
        email: profile.email,
        fullAccess: true,
        isActive: true,
      },
    })
  })

  test.beforeEach(async ({ context, page }) => {
    await injectE2eAuthCookie(context, {
      supabaseId: backofficeSupabaseId,
      email: backofficeEmail,
    })

    await page.route("**/backoffice/event-notifier/test", async (route) => {
      if (route.request().method() === "POST") {
        return route.fulfill({
          json: {
            isValid: true,
            successMessages: ["Webhook de teste enviado com sucesso"],
            errorMessages: [],
            result: { ok: true, statusCode: 200, responseBody: "ok" },
          },
        })
      }
      return route.continue()
    })
  })

  test.afterAll(async () => {
    const prisma = getPrisma()
    await prisma.backofficeEventNotifierDelivery
      .deleteMany({ where: { eventKey: "purchase_confirmed" } })
      .catch(() => null)
    await prisma.backofficeEventNotifierConfig
      .deleteMany({ where: { eventKey: "purchase_confirmed" } })
      .catch(() => null)
    if (backofficeProfileId) {
      await prisma.backofficeUser
        .deleteMany({ where: { profileId: backofficeProfileId } })
        .catch(() => null)
      await prisma.profile.deleteMany({ where: { id: backofficeProfileId } }).catch(() => null)
    }
    await disconnectPrisma()
  })

  test("configura URL, edita corpo da mensagem, envia teste e valida responsividade", async ({ page }) => {
    await page.goto("/backoffice/notificacoes-vendas")

    const newsClose = page.getByRole("button", { name: "Close" })
    const promptDismiss = page.getByRole("button", { name: "Agora não" })
    const heading = page.getByRole("heading", { name: "Central de notificações" })

    for (let attempt = 0; attempt < 4; attempt += 1) {
      if (await heading.isVisible().catch(() => false)) break
      await expect(newsClose.or(promptDismiss).or(heading)).toBeVisible({ timeout: 10000 })
      if (await newsClose.isVisible().catch(() => false)) {
        await newsClose.click({ timeout: 2000 }).catch(() => {})
        continue
      }
      if (await promptDismiss.isVisible().catch(() => false)) {
        await promptDismiss.click({ timeout: 2000 }).catch(() => {})
        continue
      }
    }

    await expect(heading).toBeVisible()

    const enableSwitch = page.getByRole("switch", { name: "Ativar disparo do webhook" })
    if ((await enableSwitch.getAttribute("aria-checked")) !== "true") {
      await enableSwitch.click()
    }
    await expect(enableSwitch).toHaveAttribute("aria-checked", "true")

    const urlInput = page.getByRole("textbox", { name: "URL do webhook" })
    await urlInput.fill(webhookUrl)

    const saveResponse = page.waitForResponse(
      (res) =>
        res.url().includes("/backoffice/event-notifier") &&
        !res.url().includes("/test") &&
        res.request().method() === "PUT"
    )
    await page.getByRole("button", { name: "Salvar configuração" }).click()
    expect((await saveResponse).status()).toBe(200)

    const testRequest = page.waitForRequest(
      (req) => req.url().includes("/backoffice/event-notifier/test") && req.method() === "POST"
    )
    await page.getByRole("button", { name: "Enviar teste" }).click()
    await testRequest

    await page.setViewportSize({ width: 1440, height: 900 })
    await page.screenshot({ path: "test-results/notificacoes-vendas-desktop.png", fullPage: true })

    const prisma = getPrisma()
    const savedConfig = await prisma.backofficeEventNotifierConfig.findFirst({
      where: { eventKey: "purchase_confirmed" },
      select: { id: true, name: true },
    })
    await prisma.backofficeEventNotifierDelivery.createMany({
      data: [
        {
          configId: savedConfig?.id ?? null,
          configName: savedConfig?.name ?? "Webhook principal",
          eventKey: "purchase_confirmed",
          idempotencyKey: `e2e-log-400-${randomUUID()}`,
          saleOrigin: "self_checkout",
          status: "failed",
          targetUrl: webhookUrl,
          payload: {
            event: "purchase.confirmed",
            buyerName: "Maria Silva",
            planName: "Corretor Studio Pro",
          },
          attemptCount: 1,
          lastStatusCode: 400,
          lastResponseBody: '{"message":"Cannot send an empty message","code":50006}',
          lastError: "HTTP 400: Cannot send an empty message",
        },
        {
          configId: savedConfig?.id ?? null,
          configName: savedConfig?.name ?? "Webhook principal",
          eventKey: "purchase_confirmed",
          idempotencyKey: `e2e-log-204-${randomUUID()}`,
          saleOrigin: "test",
          status: "sent",
          targetUrl: webhookUrl,
          payload: {
            content: "Compra confirmada (Self-checkout): **Maria Silva** — Corretor Studio Pro (R$ 297,00)",
          },
          attemptCount: 1,
          lastStatusCode: 204,
          lastResponseBody: "",
          sentAt: new Date(),
        },
      ],
    })

    await page.getByRole("button", { name: "Atualizar logs" }).click()
    await expect(page.getByText("Conteúdo da requisição")).toBeVisible({ timeout: 10000 })
    await page.getByText("Logs de Webhook").scrollIntoViewIfNeeded()
    await page.screenshot({ path: "test-results/notificacoes-vendas-logs-desktop.png" })

    await page.reload()
    await expect(heading).toBeVisible({ timeout: 10000 })
    await expect(page.getByRole("textbox", { name: "URL do webhook" })).toHaveValue(webhookUrl)

    await runResponsiveChecks(page)
    await page.setViewportSize({ width: 360, height: 800 })
    await page.screenshot({ path: "test-results/notificacoes-vendas-mobile.png", fullPage: true })
  })
})
