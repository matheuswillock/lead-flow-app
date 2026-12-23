import { expect, test } from "@playwright/test"
import { injectE2eAuthCookie } from "../../../fixtures/auth"
import { E2E_MASTER_SUPABASE_ID } from "../../../support/e2e-ids"
import { disconnectPrisma, findE2eMasterProfile } from "../../../support/db"
import { WHATS_NEW_VERSION } from "../../../../components/whats-new-modal"
import { runResponsiveChecks } from "../../../support/responsive"

test.describe("app/[supabaseId]/whatsapp/configuracoes", () => {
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

  test("renderiza configurações do WhatsApp Studio e passa nas verificações responsivas", async ({
    page,
  }) => {
    await page.goto(`/${E2E_MASTER_SUPABASE_ID}/whatsapp/configuracoes`)
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible({ timeout: 60_000 })
    await runResponsiveChecks(page)
  })

  test("identifica configurações no breadcrumb e mantém voltar à esquerda", async ({ page }) => {
    await page.goto(`/${E2E_MASTER_SUPABASE_ID}/whatsapp/configuracoes`)
    await expect(page.getByRole("navigation", { name: "breadcrumb" })).toContainText("Configurações")
    await expect(page.getByRole("link", { name: "Ir para conversas" })).toBeVisible()
    await expect(page.getByRole("link", { name: "Ir para conversas" })).toHaveAttribute(
      "href",
      `/${E2E_MASTER_SUPABASE_ID}/whatsapp`,
    )
  })

  test("exibe o QR recebido pelo polling sem exigir atualizar", async ({ page }) => {
    let connectionStatus: "disconnected" | "connecting" = "disconnected"
    let requests = 0
    await page.route("**/whatsapp-studio/connection", async (route) => {
      requests += 1
      await route.fulfill({
        json: {
          isValid: true,
          result: {
            hasAddonAccess: true,
            canManage: true,
            connection: connectionStatus === "connecting"
              ? {
                  id: "connection-1",
                  teamId: "team-1",
                  status: "connecting",
                  isEnabled: true,
                  qrCodeImage: requests > 2
                    ? "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lZkAAAAASUVORK5CYII="
                    : null,
                }
              : null,
          },
        },
      })
    })
    await page.route("**/whatsapp-studio/connection/connect", async (route) => {
      connectionStatus = "connecting"
      await route.fulfill({
        json: {
          isValid: true,
          result: {
            hasAddonAccess: true,
            canManage: true,
            connection: {
              id: "connection-1",
              teamId: "team-1",
              status: "connecting",
              isEnabled: true,
              qrCodeImage: null,
            },
          },
        },
      })
    })

    await page.goto(`/${E2E_MASTER_SUPABASE_ID}/whatsapp/configuracoes`)
    await page.getByRole("button", { name: "Conectar via QR Code" }).click()
    const qrImage = page.getByRole("img", { name: "QR Code para conectar WhatsApp" })
    await expect(qrImage).toBeVisible({ timeout: 15_000 })
    await expect(qrImage).toHaveJSProperty("naturalWidth", 1)
    expect(requests).toBeGreaterThan(2)
  })

  test("orienta nova tentativa quando a geração do QR falha", async ({ page }) => {
    await page.route("**/whatsapp-studio/connection", (route) =>
      route.fulfill({
        json: { isValid: true, result: { hasAddonAccess: true, canManage: true, connection: null } },
      }),
    )
    await page.route("**/whatsapp-studio/connection/connect", (route) =>
      route.fulfill({ status: 503, json: { isValid: false, errorMessages: ["erro interno"] } }),
    )
    await page.goto(`/${E2E_MASTER_SUPABASE_ID}/whatsapp/configuracoes`)
    await page.getByRole("button", { name: "Conectar via QR Code" }).click()
    await expect(page.getByText("Não foi possível gerar um QR Code no momento. Tente novamente em instantes.")).toBeVisible()
    await expect(page.getByRole("button", { name: "Conectar via QR Code" })).toBeEnabled()
  })

  test("só desconecta o número após confirmação explícita", async ({ page }) => {
    let isDisconnected = false
    let disconnectRequests = 0

    await page.route("**/whatsapp-studio/connection", (route) =>
      route.fulfill({
        json: {
          isValid: true,
          result: {
            hasAddonAccess: true,
            canManage: true,
            connection: isDisconnected
              ? null
              : {
                  id: "connection-1",
                  teamId: "team-1",
                  status: "connected",
                  isEnabled: true,
                  phoneNumber: "5511999999999",
                },
          },
        },
      }),
    )
    await page.route("**/whatsapp-studio/connection/disconnect", (route) => {
      disconnectRequests += 1
      isDisconnected = true
      return route.fulfill({
        json: {
          isValid: true,
          result: { hasAddonAccess: true, canManage: true, connection: null },
        },
      })
    })

    await page.goto(`/${E2E_MASTER_SUPABASE_ID}/whatsapp/configuracoes`)
    const disconnectButton = page.getByRole("button", { name: "Desconectar número" })
    await expect(disconnectButton).toBeVisible()

    await disconnectButton.click()
    const confirmation = page.getByRole("alertdialog")
    await expect(confirmation).toBeVisible()
    expect(disconnectRequests).toBe(0)
    await page.keyboard.press("Escape")
    await expect(confirmation).toBeHidden()
    expect(disconnectRequests).toBe(0)

    await disconnectButton.click()
    await expect(confirmation).toBeVisible()
    await confirmation.getByRole("button", { name: "Cancelar" }).click()
    await expect(confirmation).toBeHidden()
    expect(disconnectRequests).toBe(0)

    await disconnectButton.click()
    await confirmation.getByRole("button", { name: "Desconectar", exact: true }).click()
    await expect(page.getByText("Nenhum número conectado no momento")).toBeVisible()
    expect(disconnectRequests).toBe(1)
  })
})
