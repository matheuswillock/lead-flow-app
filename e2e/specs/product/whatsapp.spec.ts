import { expect, test } from "@playwright/test"
import { injectE2eAuthCookie } from "../../fixtures/auth"
import { E2E_MASTER_SUPABASE_ID } from "../../support/e2e-ids"
import { disconnectPrisma, findE2eMasterProfile } from "../../support/db"
import { WHATS_NEW_VERSION } from "../../../components/whats-new-modal"
import { runResponsiveChecks } from "../../support/responsive"

test.use({
  launchOptions: {
    args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"],
  },
})

test.describe("app/[supabaseId]/whatsapp", () => {
  test.setTimeout(180_000)

  test.beforeEach(async ({ context }) => {
    const profile = await findE2eMasterProfile()
    expect(profile, "Seed E2E ausente — rode `bun run db:seed:e2e`").not.toBeNull()
    await injectE2eAuthCookie(context)
    await context.addInitScript(
      ({ supabaseId, version }: { supabaseId: string; version: string }) => {
        window.localStorage.setItem(`whats-new:seen:${version}:${supabaseId}`, "true")
      },
      { supabaseId: E2E_MASTER_SUPABASE_ID, version: WHATS_NEW_VERSION },
    )
  })

  test.afterAll(async () => {
    await disconnectPrisma()
  })

  test("renderiza WhatsApp Studio ou paywall Beta e passa nas verificações responsivas", async ({
    page,
  }) => {
    await page.goto(`/${E2E_MASTER_SUPABASE_ID}/whatsapp`)
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible({ timeout: 60_000 })
    await runResponsiveChecks(page)
  })

  test("não oferece configurações como subitem lateral do WhatsApp", async ({ page }) => {
    await page.goto(`/${E2E_MASTER_SUPABASE_ID}/whatsapp`)
    await expect(
      page.locator(`[data-sidebar="sidebar"] a[href="/${E2E_MASTER_SUPABASE_ID}/whatsapp/configuracoes"]`),
    ).toHaveCount(0)
  })

  test("mostra o loading global durante o reload da rota autenticada", async ({ page }) => {
    await page.goto(`/${E2E_MASTER_SUPABASE_ID}/whatsapp`)
    await expect(page.getByRole("heading", { name: "WhatsApp Studio" })).toBeVisible()

    // O loading pode durar menos que o intervalo entre duas consultas do Playwright: a própria página
    // registra se ele chegou a ser exibido.
    await page.addInitScript(() => {
      const recordLoading = () => {
        const loading = document.querySelector('[role="status"][aria-label="Carregando o Corretor Studio"]')
        if (loading?.checkVisibility()) Object.assign(window, { e2eSawLoading: true })
      }
      new MutationObserver(recordLoading).observe(document, { childList: true, subtree: true })
    })
    await page.reload({ waitUntil: "commit" })
    await expect.poll(() => page.evaluate(() => "e2eSawLoading" in window)).toBe(true)
    await expect(page.getByRole("heading", { name: "WhatsApp Studio" })).toBeVisible({
      timeout: 60_000,
    })
  })

  test("permite tentar novamente quando a lista de conversas falha", async ({ page }) => {
    let allowRetry = false
    await page.route(/\/api\/q\/teams\/[^/]+\/whatsapp-studio\/connection$/, (route) =>
      route.fulfill({
        json: {
          isValid: true,
          errorMessages: [],
          result: {
            hasAddonAccess: true,
            canManage: true,
            connection: {
              id: "connection-e2e",
              teamId: "team-e2e",
              status: "connected",
              isEnabled: true,
              phoneNumber: "5511999999999",
              displayName: "E2E",
              qrCode: null,
              qrCodeImage: null,
              connectedAt: null,
              disconnectedReason: null,
            },
          },
        },
      }),
    )
    await page.route(/\/api\/q\/teams\/[^/]+\/whatsapp-studio\/conversations(?:\?.*)?$/, (route) => {
      if (!allowRetry) {
        return route.fulfill({
          status: 500,
          json: { isValid: false, errorMessages: ["Falha simulada ao carregar conversas"] },
        })
      }
      return route.fulfill({
        json: {
          isValid: true,
          errorMessages: [],
          result: { conversations: [], nextCursor: null },
        },
      })
    })
    await page.route("**/api/q/leads/tags", (route) => route.fulfill({ json: [] }))
    await page.route(/\/api\/q\/teams\/[^/]+\/members$/, (route) =>
      route.fulfill({ json: { isValid: true, errorMessages: [], result: { members: [] } } }),
    )

    await page.goto(`/${E2E_MASTER_SUPABASE_ID}/whatsapp`)
    const conversationLoadError = page.getByRole("alert").filter({ hasText: "Falha simulada ao carregar conversas" })
    await expect(conversationLoadError).toBeVisible()
    allowRetry = true
    await page.getByRole("button", { name: "Tentar novamente" }).click()
    await expect(page.getByText("Nenhuma conversa ainda")).toBeVisible()
    await expect(conversationLoadError).toHaveCount(0)
  })

  test("descarta a gravação quando a conversa muda antes de parar", async ({ page, context }) => {
    await context.grantPermissions(["microphone"])
    let mediaUploadCount = 0
    const conversations = ["conversation-a", "conversation-b"].map((id, index) => ({
      id,
      teamId: "team-e2e",
      connectionId: "connection-e2e",
      leadId: null,
      sdrProfileId: null,
      closerProfileId: null,
      contactPhone: `551199999990${index}`,
      contactName: `Contato ${index === 0 ? "A" : "B"}`,
      contactAvatarUrl: null,
      lastMessagePreview: null,
      lastMessageAt: null,
      unreadCount: 0,
      createdAt: "2026-12-19T00:00:00.000Z",
      updatedAt: "2026-12-19T00:00:00.000Z",
      lead: null,
      leads: [],
      sdr: null,
      closer: null,
      responsible: null,
    }))

    await page.route(/\/api\/q\/teams\/[^/]+\/whatsapp-studio\/connection$/, (route) =>
      route.fulfill({
        json: {
          isValid: true,
          errorMessages: [],
          result: {
            hasAddonAccess: true,
            canManage: true,
            features: { audioRecording: true },
            connection: {
              id: "connection-e2e",
              teamId: "team-e2e",
              status: "connected",
              isEnabled: true,
              phoneNumber: "5511999999999",
              displayName: "E2E",
              qrCode: null,
              qrCodeImage: null,
              connectedAt: null,
              disconnectedReason: null,
            },
          },
        },
      }),
    )
    await page.route(/\/api\/q\/teams\/[^/]+\/whatsapp-studio\/conversations(?:\?.*)?$/, (route) =>
      route.fulfill({
        json: {
          isValid: true,
          errorMessages: [],
          result: { conversations, nextCursor: null },
        },
      }),
    )
    await page.route(/\/api\/q\/teams\/[^/]+\/whatsapp-studio\/conversations\/[^/]+\/messages(?:\?.*)?$/, (route) =>
      route.fulfill({
        json: {
          isValid: true,
          errorMessages: [],
          result: { messages: [], nextCursor: null },
        },
      }),
    )
    await page.route(/\/api\/q\/teams\/[^/]+\/whatsapp-studio\/conversations\/[^/]+\/media$/, (route) => {
      mediaUploadCount += 1
      return route.fulfill({
        json: {
          isValid: true,
          errorMessages: [],
          result: {
            mediaUrl: "https://example.test/recording.ogg",
            type: "audio",
            fileName: "recording.ogg",
            mimeType: "audio/ogg; codecs=opus",
            size: 128,
          },
        },
      })
    })
    await page.route("**/api/q/leads/tags", (route) => route.fulfill({ json: [] }))
    await page.route(/\/api\/q\/teams\/[^/]+\/members$/, (route) =>
      route.fulfill({ json: { isValid: true, errorMessages: [], result: { members: [] } } }),
    )
    await page.route(/\/api\/q\/teams\/[^/]+\/whatsapp-studio\/conversations\/[^/]+\/read$/, (route) =>
      route.fulfill({ status: 204, body: "" }),
    )

    await page.goto(`/${E2E_MASTER_SUPABASE_ID}/whatsapp`)
    await expect(page.getByRole("button", { name: "Contato A" })).toBeVisible()
    await page.getByRole("button", { name: "Contato A" }).click()
    await page.getByRole("button", { name: "Gravar áudio" }).click()
    await expect(page.getByRole("button", { name: "Pausar gravação para ouvir prévia" })).toBeVisible()
    await expect(page.getByRole("timer")).toHaveText("0:01")

    await page.getByRole("button", { name: "Contato B" }).click()
    await expect(page.getByRole("heading", { name: "Contato B" })).toBeVisible()
    const stopRecording = page.getByRole("button", { name: "Pausar gravação para ouvir prévia" })
    if (await stopRecording.count()) {
      await stopRecording.click()
    }

    await expect(page.getByRole("button", { name: "Gravar áudio" })).toBeEnabled()
    await expect.poll(() => mediaUploadCount).toBe(0)
    await expect(page.getByText("áudio gravado")).toHaveCount(0)
  })

  test("bloqueia o uso quando desconectado e exibe botão de reconexão para o master", async ({
    page,
  }) => {
    await page.route(/\/api\/q\/teams\/[^/]+\/whatsapp-studio\/connection$/, (route) =>
      route.fulfill({
        json: {
          isValid: true,
          errorMessages: [],
          result: {
            hasAddonAccess: true,
            canManage: true,
            connection: {
              id: "connection-e2e",
              teamId: "team-e2e",
              status: "logged_out",
              isEnabled: true,
              phoneNumber: "5511920115511",
              displayName: "Backstage",
              qrCode: null,
              qrCodeImage: null,
              connectedAt: null,
              disconnectedReason: "401: logged out from another device",
            },
          },
        },
      }),
    )

    await page.goto(`/${E2E_MASTER_SUPABASE_ID}/whatsapp`)
    await expect(
      page.getByRole("heading", { name: "WhatsApp desconectado — conexão pendente" }),
    ).toBeVisible()
    const reconnectLink = page.getByRole("link", { name: "Reconectar WhatsApp" })
    await expect(reconnectLink).toBeVisible()
    await expect(reconnectLink).toHaveAttribute(
      "href",
      `/${E2E_MASTER_SUPABASE_ID}/whatsapp/configuracoes`,
    )
    await expect(page.getByPlaceholder("Buscar conversa ou telefone")).toHaveCount(0)
  })
})
