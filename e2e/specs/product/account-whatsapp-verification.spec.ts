import { randomUUID } from "node:crypto"
import { expect, test, type Page } from "@playwright/test"
import { WHATS_NEW_VERSION } from "../../../components/whats-new-modal"
import { createProfileOutput } from "../../../app/api/v1/profiles/DTO/profileResponseDTO"
import { API_CLIENT_BASE } from "../../../lib/route-map"
import { injectE2eAuthCookie } from "../../fixtures/auth"
import { disconnectPrisma, getPrisma } from "../../support/db"
import { runResponsiveChecks } from "../../support/responsive"

const appOrigin = new URL(
  process.env.E2E_BASE_URL ||
    process.env.PLAYWRIGHT_BASE_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    "http://127.0.0.1:3000",
).origin

type WhatsAppFixture = { profileId: string; supabaseId: string; email: string; teamId: string }

async function createWhatsAppFixture(): Promise<WhatsAppFixture> {
  const prisma = getPrisma()
  const supabaseId = randomUUID()
  const email = `e2e.whatsapp-verification.${randomUUID()}@example.com`
  const profile = await prisma.profile.create({
    data: {
      supabaseId,
      email,
      fullName: "E2E WhatsApp User",
      phone: "11987654321",
      isMaster: true,
      hasPermanentSubscription: true,
      subscriptionStatus: "active",
      whatsappPhoneVerifiedAt: null,
    },
    select: { id: true },
  })
  const team = await prisma.team.create({
    data: { name: `E2E WhatsApp ${supabaseId.slice(0, 8)}`, masterId: profile.id },
  })
  await prisma.teamMember.create({
    data: { teamId: team.id, profileId: profile.id, role: "manager" },
  })
  await prisma.profile.update({ where: { id: profile.id }, data: { activeTeamId: team.id } })
  return { profileId: profile.id, supabaseId, email, teamId: team.id }
}

async function deleteWhatsAppFixture(fixture: WhatsAppFixture) {
  const prisma = getPrisma()
  await prisma.profile.update({ where: { id: fixture.profileId }, data: { activeTeamId: null } })
  await prisma.teamMember.deleteMany({ where: { profileId: fixture.profileId } })
  await prisma.team.deleteMany({ where: { id: fixture.teamId } })
  await prisma.profile.deleteMany({ where: { id: fixture.profileId } })
}

const dashboardPath = (supabaseId: string) => `/${supabaseId}/dashboard`
const accountPath = (supabaseId: string) => `/${supabaseId}/account`
const phone = "11987654321"

async function mockAccountApi(
  page: Page,
  fixture: WhatsAppFixture,
  options: { requestError?: boolean } = {},
) {
  let requestedPhone: string | null = null
  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url())
    if (url.origin !== appOrigin) return route.abort()
    const pathname = url.pathname.startsWith(`${API_CLIENT_BASE}/`)
      ? url.pathname.replace(API_CLIENT_BASE, "/api/v1")
      : url.pathname
    const method = route.request().method()

    if (method === "GET" && pathname === `/api/v1/profiles/${fixture.supabaseId}`) {
      const prisma = getPrisma()
      const profile = await prisma.profile.findUnique({
        where: { id: fixture.profileId },
        include: {
          googleConnection: {
            select: { refreshToken: true, revokedAt: true, googleEmail: true },
          },
          operators: {
            select: {
              id: true,
              fullName: true,
              profileIconUrl: true,
              email: true,
              role: true,
              functions: true,
              googleConnection: {
                select: { refreshToken: true, revokedAt: true, googleEmail: true },
              },
            },
          },
          manager: {
            select: {
              id: true,
              fullName: true,
              profileIconUrl: true,
              email: true,
              role: true,
              functions: true,
            },
          },
        },
      })
      const activeTeamMembership = profile?.activeTeamId
        ? await prisma.teamMember.findUnique({
            where: {
              teamId_profileId: {
                teamId: profile.activeTeamId,
                profileId: profile.id,
              },
            },
            select: {
              role: true,
              functions: true,
              canCreateAccountUsers: true,
              canManageAccountTeams: true,
              canTransferAccountLeads: true,
            },
          })
        : null

      return route.fulfill({
        status: 200,
        json: createProfileOutput(profile ? { ...profile, activeTeamMembership } : null),
      })
    }

    if (method === "PUT" && pathname === `/api/v1/profiles/${fixture.supabaseId}`) {
      const updates = route.request().postDataJSON() as {
        phone?: string
        phoneCountry?: string
      }
      return route.fulfill({
        status: 200,
        json: {
          isValid: true,
          successMessages: [],
          errorMessages: [],
          result: updates,
        },
      })
    }

    if (method === "POST" && pathname === "/api/v1/subscriptions/check") {
      return route.fulfill({
        status: 200,
        json: {
          isValid: true,
          successMessages: [],
          errorMessages: [],
          result: { userExists: true, hasActiveSubscription: true, userRole: "master" },
        },
      })
    }

    if (pathname.endsWith("/whatsapp-verification/request-code")) {
      if (options.requestError) {
        return route.fulfill({ status: 400, json: { error: "Falha simulada ao enviar código." } })
      }
      const body = route.request().postDataJSON() as { phone?: unknown }
      requestedPhone = typeof body.phone === "string" ? body.phone : null
      return route.fulfill({ status: 202, json: { success: true, challengeId: "fake-challenge" } })
    }

    if (pathname.endsWith("/whatsapp-verification/verify-code")) {
      const body = route.request().postDataJSON() as { challengeId?: string; code?: string }
      if (body.challengeId !== "fake-challenge" || body.code !== "654321" || !requestedPhone) {
        return route.fulfill({ status: 400, json: { error: "Código inválido ou expirado." } })
      }
      await getPrisma().profile.update({
        where: { id: fixture.profileId },
        data: { whatsappPhoneVerifiedAt: new Date() },
      })
      return route.fulfill({ status: 200, json: { success: true } })
    }

    // Let the isolated E2E app persist profile state; external providers stay blocked.
    return route.continue()
  })
}

test.describe("verificação de WhatsApp na conta", () => {
  let fixture: WhatsAppFixture | undefined

  test.beforeEach(async ({ context }) => {
    fixture = await createWhatsAppFixture()
    await injectE2eAuthCookie(context, { supabaseId: fixture.supabaseId, email: fixture.email })
    await context.addInitScript(
      ({ supabaseId, version }: { supabaseId: string; version: string }) => {
        window.localStorage.setItem(`whats-new:seen:${version}:${supabaseId}`, "true")
      },
      { supabaseId: fixture.supabaseId, version: WHATS_NEW_VERSION },
    )
  })

  test.afterEach(async () => {
    if (fixture) await deleteWhatsAppFixture(fixture)
    fixture = undefined
  })

  test.afterAll(async () => {
    await disconnectPrisma()
  })

  test("usuário verificado não recebe alerta e vê o estado confirmado no painel", async ({
    page,
  }) => {
    const user = fixture!
    await getPrisma().profile.update({
      where: { id: user.profileId },
      data: { whatsappPhoneVerifiedAt: new Date() },
    })
    await mockAccountApi(page, user)

    await page.goto(dashboardPath(user.supabaseId))

    await expect(page.getByRole("main")).toBeVisible({ timeout: 30_000 })
    await expect(page.getByRole("heading", { name: "Verifique seu WhatsApp" })).toHaveCount(0)
    await page.goto(accountPath(user.supabaseId))
    await expect(page.getByRole("textbox", { name: "Telefone" })).toBeVisible()
    await expect(page.getByRole("textbox", { name: "Telefone" })).toHaveValue("(11) 98765-4321")
    await expect(page.getByRole("textbox", { name: "Número de WhatsApp" })).toHaveCount(0)
    await expect(
      page.getByRole("status").filter({ hasText: /^WhatsApp verificado$/ }),
    ).toBeVisible()
    await runResponsiveChecks(page, { touchTargets: { selector: 'input[type="tel"]' } })
  })

  test("seleciona outro país e envia telefone nacional e país no perfil", async ({ page }) => {
    const user = fixture!
    await mockAccountApi(page, user)
    await page.goto(accountPath(user.supabaseId))

    const phone = page.getByRole("textbox", { name: "Telefone" })
    await expect(phone).toBeVisible({ timeout: 30_000 })
    await page.getByRole("combobox").first().click()
    await page.getByPlaceholder("Buscar país").fill("Estados Unidos")
    await page.getByRole("option", { name: "Estados Unidos" }).click()
    await phone.fill("2025550123")
    const saveButton = page.getByRole("button", { name: "Salvar alterações" })
    await expect(phone).toHaveValue(/202.*555.*0123/)
    await expect(saveButton).toBeEnabled()
    const updateResponse = page.waitForResponse(
      (response) =>
        response.request().method() === "PUT" &&
        response.url().includes(`/profiles/${user.supabaseId}`),
    )
    await saveButton.click()
    const response = await updateResponse
    expect(response.status()).toBe(200)
    expect(response.request().postDataJSON()).toMatchObject({
      phone: "2025550123",
      phoneCountry: "US",
    })
    await runResponsiveChecks(page, { touchTargets: { selector: 'input[type="tel"]' } })
  })

  test("usuário não verificado continua no dashboard sem alerta e pode confirmar o telefone na conta", async ({
    page,
  }) => {
    const user = fixture!
    await mockAccountApi(page, user)

    await page.goto(dashboardPath(user.supabaseId))
    await expect(page.getByRole("main")).toBeVisible({ timeout: 30_000 })
    await expect(page.getByRole("heading", { name: "Verifique seu WhatsApp" })).toHaveCount(0)
    await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible()

    await page.goto(accountPath(user.supabaseId))
    await expect(page.getByRole("heading", { name: "Minha conta" })).toBeVisible()
    await expect(page.getByRole("textbox", { name: "Telefone" })).toBeVisible()

    await page.getByRole("button", { name: "Enviar código" }).click()
    const otp = page.getByLabel("Código de verificação")
    await expect(otp).toBeVisible()
    await otp.fill("654321")
    expect(page.url()).not.toContain("654321")
    await page.getByRole("button", { name: "Confirmar código" }).click()

    await expect(page).toHaveURL(accountPath(user.supabaseId))
    await expect(
      page.getByRole("status").filter({ hasText: /^WhatsApp verificado$/ }),
    ).toBeVisible()
    expect(page.url()).not.toContain("654321")
  })

  test("erro do transporte falso permanece acessível no painel e não expõe o código", async ({
    page,
  }) => {
    const user = fixture!
    await mockAccountApi(page, user, { requestError: true })

    await page.goto(accountPath(user.supabaseId))
    await expect(page.getByRole("textbox", { name: "Telefone" })).toBeVisible({
      timeout: 30_000,
    })
    await page.getByRole("button", { name: "Enviar código" }).click()
    await expect(
      page.getByRole("alert").filter({ hasText: /^Falha simulada ao enviar código\.$/ }),
    ).toHaveText("Falha simulada ao enviar código.")
    expect(page.url()).not.toContain("654321")
  })
})
