import { randomUUID } from "node:crypto"
import { expect, test, type BrowserContext, type Page } from "@playwright/test"
import { injectE2eAuthCookie } from "../../fixtures/auth"
import { disconnectPrisma, getPrisma } from "../../support/db"
import { runResponsiveChecks } from "../../support/responsive"
import { WHATS_NEW_VERSION } from "../../../components/whats-new-modal"

const DAY_MS = 24 * 60 * 60 * 1000
const UUID_ERROR = "Inconsistent column data"
const RENEWAL_PAYER = {
  name: "E2E Renovação Assinatura",
  email: "renewal@example.com",
  cellphone: "11999998888",
  taxId: "52998224725",
}

// Reproduz o bug de produção: profiles.subscriptionId guarda o id do provedor (texto, não UUID)
// e a renovação gravava esse valor na coluna uuid billing_grace_payments.subscription_id, que é FK
// para corretor_studio_profile_subscriptions.id. Esperado: a cobrança nasce ligada à linha da assinatura.
test.describe("renovação grava a referência da assinatura", () => {
  // O roteador só escolhe provedor ativo e saudável. O seed traz a linha ABACATE_PAY/DEV desabilitada:
  // este spec liga a linha só durante o teste e restaura o estado original depois.
  let original: { id: string; enabled: boolean; rolloutState: "DISABLED" | "ACTIVE"; healthStatus: "UNKNOWN" | "HEALTHY" } | null = null

  test.beforeAll(async () => {
    const prisma = getPrisma()
    const row = await prisma.paymentProviderConfig.findFirstOrThrow({
      where: { providerKey: "ABACATE_PAY", environment: "DEV" },
    })
    original = { id: row.id, enabled: row.enabled, rolloutState: row.rolloutState, healthStatus: row.healthStatus }
    await prisma.paymentProviderConfig.update({
      where: { id: row.id },
      data: { enabled: true, rolloutState: "ACTIVE", healthStatus: "HEALTHY", killSwitch: false, isDefault: true },
    })
  })

  test.afterAll(async () => {
    if (original) {
      await getPrisma().paymentProviderConfig.update({
        where: { id: original.id },
        data: { enabled: original.enabled, rolloutState: original.rolloutState, healthStatus: original.healthStatus },
      })
    }
    await disconnectPrisma()
  })

  /** Master com assinatura paga (não vitalícia) cujo `profiles.subscriptionId` é o id do provedor. */
  async function createRenewalMaster() {
    const prisma = getPrisma()
    const supabaseId = randomUUID()
    const profile = await prisma.profile.create({
      data: {
        email: `e2e.renewal.${randomUUID()}@example.com`,
        supabaseId,
        fullName: "E2E Renovação Assinatura",
        isMaster: true,
        subscriptionStatus: "active",
        subscriptionId: `external-adhesion-${randomUUID()}`,
        subscriptionCycle: "monthly",
        subscriptionNextDueDate: new Date(Date.now() + 30 * DAY_MS),
        phone: "+15555550199",
        whatsappPhoneVerifiedAt: new Date(),
      },
    })
    const team = await prisma.team.create({
      data: { name: `E2E Renovação ${supabaseId.slice(0, 8)}`, masterId: profile.id },
    })
    await prisma.teamMember.create({ data: { teamId: team.id, profileId: profile.id, role: "manager" } })
    await prisma.profile.update({ where: { id: profile.id }, data: { activeTeamId: team.id } })
    const subscriptionRow = await prisma.profileSubscription.create({
      data: { profileId: profile.id, subscriptionStatus: "active" },
    })
    return { supabaseId, profileId: profile.id, subscriptionRowId: subscriptionRow.id }
  }

  async function hideWhatsNew(context: BrowserContext, supabaseId: string) {
    await context.addInitScript(
      ({ userId, version }: { userId: string; version: string }) => {
        window.localStorage.setItem(`whats-new:seen:${version}:${userId}`, "true")
      },
      { userId: supabaseId, version: WHATS_NEW_VERSION },
    )
  }

  async function continueToPix(page: Page) {
    await page.getByRole("button", { name: "Continuar" }).click()
    await expect(page.getByLabel("Dados do pagador").getByRole("heading", { name: "Dados do pagador" })).toBeVisible()
    await page.getByLabel("Nome completo").fill(RENEWAL_PAYER.name)
    await page.getByLabel("E-mail").fill(RENEWAL_PAYER.email)
    await page.getByLabel("Telefone").fill(RENEWAL_PAYER.cellphone)
    await page.getByLabel("CPF ou CNPJ").fill(RENEWAL_PAYER.taxId)
    await page.getByRole("button", { name: "Continuar" }).click()
    await expect(page.getByRole("heading", { name: "Pagamento por PIX" })).toBeVisible()
  }

  test("API: a cobrança da renovação nasce ligada à linha de assinatura, sem erro de UUID", async ({ context }) => {
    const { supabaseId, profileId, subscriptionRowId } = await createRenewalMaster()
    await injectE2eAuthCookie(context, { supabaseId })

    const response = await context.request.post("/api/v1/billing-grace-payment", {
      data: {
        idempotencyKey: randomUUID(),
        cycle: "monthly",
        termsAccepted: true,
        payer: RENEWAL_PAYER,
      },
    })
    const body = await response.text()
    expect(body, "a renovação não pode falhar com erro de UUID").not.toContain(UUID_ERROR)

    const payments = await getPrisma().billingGracePayment.findMany({ where: { accountId: profileId } })
    expect(payments, `resposta ${response.status()}: ${body.slice(0, 400)}`).toHaveLength(1)
    expect(payments[0].subscriptionId).toBe(subscriptionRowId)
  })

  test("UI: gerar o PIX na tela de renovação não mostra erro de UUID", async ({ context, page }) => {
    const { supabaseId } = await createRenewalMaster()
    await injectE2eAuthCookie(context, { supabaseId })
    await hideWhatsNew(context, supabaseId)

    await page.goto(`/pagamento/${supabaseId}`)
    await expect(page.getByRole("heading", { name: "Renove sua assinatura" })).toBeVisible()
    await continueToPix(page)

    const responsePromise = page.waitForResponse(
      (res) => res.request().method() === "POST" && res.url().includes("/billing-grace-payment"),
    )
    await page.getByRole("button", { name: "Gerar QR Code PIX" }).click()
    const response = await responsePromise
    const body = await response.text()
    expect(body, "o POST da renovação não pode falhar com erro de UUID").not.toContain(UUID_ERROR)
    await expect(page.getByText(UUID_ERROR)).toHaveCount(0)
    // O toast de erro do sistema tem botão de fechar menor que 44px (dívida de acessibilidade do
    // componente). Excluído só o toast; a tela da renovação segue no check.
    await runResponsiveChecks(page, {
      touchTargets: { ignoreSelector: '[data-slot="toast-viewport"], [data-slot="toast-viewport"] *' },
    })
  })

  test("UI: falha ao gerar o PIX mostra toast genérico e não expõe o erro técnico", async ({ context, page }) => {
    const { supabaseId } = await createRenewalMaster()
    await injectE2eAuthCookie(context, { supabaseId })
    await hideWhatsNew(context, supabaseId)

    // Simula a falha de produção: o servidor devolve a mensagem interna do Prisma.
    const technical = "Invalid `prisma.billingGracePayment.create()` invocation: Inconsistent column data"
    await page.route("**/api/**/billing-grace-payment**", async (route) => {
      if (route.request().method() !== "POST") return route.continue()
      await route.fulfill({
        status: 400,
        contentType: "application/json",
        body: JSON.stringify({ isValid: false, successMessages: [], errorMessages: [technical], result: null }),
      })
    })

    await page.goto(`/pagamento/${supabaseId}`)
    await expect(page.getByRole("heading", { name: "Renove sua assinatura" })).toBeVisible()
    await continueToPix(page)
    await page.getByRole("button", { name: "Gerar QR Code PIX" }).click()

    await expect(page.getByText("Erro ao processar. Tente novamente.")).toBeVisible()
    await expect(page.getByText(UUID_ERROR)).toHaveCount(0)
    await expect(page.getByText("Invalid `prisma")).toHaveCount(0)
  })
})
