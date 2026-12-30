import { randomUUID } from "node:crypto"
import { join } from "node:path"
import { expect, test, type BrowserContext, type Page } from "@playwright/test"
import { injectE2eAuthCookie } from "../../fixtures/auth"
import { disconnectPrisma, getPrisma } from "../../support/db"
import { E2E_MASTER_SUPABASE_ID } from "../../support/e2e-ids"
import { runResponsiveChecks } from "../../support/responsive"
import { WHATS_NEW_VERSION } from "../../../components/whats-new-modal"

const PIX_CODE = "000201PIX-E2E"
const TERMS_TEXT = "Ao pagar, você concorda com os"

type GraceState = {
  /** `completed` passa a valer no próximo GET do pagamento (a tela consulta a cada 5s). */
  status: "pending" | "completed"
  createRequests: Record<string, unknown>[]
}

function envelope(result: unknown) {
  return JSON.stringify({ isValid: true, successMessages: [], errorMessages: [], result })
}

function quotePayload(taxId = "12345678909") {
  return {
    payer: {
      name: "Master E2E",
      email: "master@example.com",
      cellphone: "11999998888",
      taxId,
    },
    cycles: [
      {
        cycle: "monthly",
        label: "Mensal",
        months: 1,
        periodStart: new Date().toISOString(),
        periodEnd: new Date(Date.now() + 30 * 86_400_000).toISOString(),
        planPixTotal: 59.9,
        planCardTotal: null,
        maxInstallments: 1,
        unlimitedUsers: false,
        billedUsers: [],
        accountUsers: [],
        accountTeams: [{ id: "team-1", name: "Time Principal" }],
        billedTeams: [],
        extraUserPrice: 0,
        extraTeamPrice: 0,
        extraUsersTotal: 0,
        extraTeamsTotal: 0,
        pixTotal: 59.9,
        cardTotal: null,
        losesUnlimitedUsers: false,
      },
    ],
    currentCycle: "monthly",
    hasUnlimitedUsers: false,
    expiresAt: new Date(Date.now() + 600_000).toISOString(),
    cardCheckout: null,
  }
}

function paymentPayload(status: GraceState["status"]) {
  return {
    id: "grace-payment-e2e",
    status,
    amountCents: 5990,
    effectivePriceCents: 5990,
    paymentInstructions: {
      brCode: PIX_CODE,
      brCodeBase64: "iVBORw0KGgo=",
      expiresAt: new Date(Date.now() + 600_000).toISOString(),
    },
  }
}

async function openBillingGrace(context: BrowserContext, page: Page, taxId?: string): Promise<GraceState> {
  await injectE2eAuthCookie(context)
  await context.addInitScript(
    ({ supabaseId, version }: { supabaseId: string; version: string }) => {
      window.localStorage.setItem(`whats-new:seen:${version}:${supabaseId}`, "true")
    },
    { supabaseId: E2E_MASTER_SUPABASE_ID, version: WHATS_NEW_VERSION },
  )

  const state: GraceState = { status: "pending", createRequests: [] }

  await page.route("**/api/**/billing-grace-payment**", async (route) => {
    const request = route.request()
    if (request.method() === "POST") {
      state.createRequests.push(request.postDataJSON() as Record<string, unknown>)
      await route.fulfill({ status: 201, contentType: "application/json", body: envelope(paymentPayload("pending")) })
      return
    }
    // GET com paymentId: consulta do pagamento criado. Sem ele: quote da renovação.
    const isPaymentStatus = request.url().includes("paymentId=")
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: envelope(isPaymentStatus ? paymentPayload(state.status) : quotePayload(taxId)),
    })
  })

  return state
}

test.describe("regularização da assinatura", () => {
  test("permite corrigir os dados do pagador e não avança com CPF/CNPJ inválido", async ({
    context,
    page,
  }) => {
    const state = await openBillingGrace(context, page, "")

    await page.goto(`/pagamento/${E2E_MASTER_SUPABASE_ID}`)
    await page.getByRole("button", { name: "Continuar" }).click()

    const cpfCnpj = page.getByLabel("CPF ou CNPJ")
    await expect(cpfCnpj).toBeVisible()
    await expect(cpfCnpj).toHaveValue("")
    await expect(page.getByLabel("Nome completo")).toHaveValue("Master E2E")
    await expect(page.getByLabel("E-mail")).toHaveValue("master@example.com")
    await expect(page.getByLabel("Telefone")).toHaveValue("(11) 99999-8888")

    await page.getByRole("button", { name: "Continuar" }).click()
    const payerPanel = page.getByLabel("Dados do pagador")
    await expect(payerPanel.getByText("Informe um CPF ou CNPJ válido.")).toBeVisible()
    await expect(page.getByLabel("CPF ou CNPJ")).toBeVisible()
    await expect(payerPanel.getByRole("heading", { name: "Dados do pagador" })).toBeVisible()
    await expect(page.getByRole("button", { name: "Gerar QR Code PIX" })).toHaveCount(0)
    await page.getByLabel("CPF ou CNPJ").fill("123.456.789-09")
    await page.getByRole("button", { name: "Continuar" }).click()
    await expect(page.getByRole("heading", { name: "Pagamento por PIX" })).toBeVisible()
    await page.getByRole("button", { name: "Gerar QR Code PIX" }).click()
    expect(state.createRequests[0]).toMatchObject({
      payer: {
        name: "Master E2E",
        email: "master@example.com",
        cellphone: "11999998888",
        taxId: "12345678909",
      },
    })
    await runResponsiveChecks(page)
  })

  test("prazo e itens antes do pagamento; PIX gerado pelo envio com termos implícitos", async ({ context, page }) => {
    const state = await openBillingGrace(context, page)

    await page.goto(`/pagamento/${E2E_MASTER_SUPABASE_ID}`)
    await expect(page.getByRole("heading", { name: "Renove sua assinatura" })).toBeVisible()
    await expect(page.getByRole("heading", { name: "Período do plano" })).toBeVisible()
    await expect(page.getByText("Com atraso maior que o período escolhido, começa no dia do pagamento.")).toBeVisible()
    await expect(page.getByText("R$ 59,90").first()).toBeAttached()

    // Fase "Plano e itens": não há envio nem aviso de termos; Continuar leva aos dados do pagador.
    await expect(page.getByRole("button", { name: "Gerar QR Code PIX" })).toHaveCount(0)
    await expect(page.getByText(TERMS_TEXT)).toHaveCount(0)
    await page.getByRole("button", { name: "Continuar" }).click()
    await expect(page.getByLabel("Dados do pagador").getByRole("heading", { name: "Dados do pagador" })).toBeVisible()
    await page.getByRole("button", { name: "Continuar" }).click()

    // Fase "Pagamento": o aviso de termos aparece junto ao envio.
    await expect(page.getByRole("heading", { name: "Pagamento por PIX" })).toBeVisible()
    await expect(page.getByText(TERMS_TEXT)).toBeVisible()
    await expect(page.getByRole("checkbox")).toHaveCount(0)
    expect(state.createRequests).toHaveLength(0)

    await page.getByRole("button", { name: "Gerar QR Code PIX" }).click()
    await expect(page.getByText(PIX_CODE)).toBeAttached()
    await expect(page.getByAltText("QR Code PIX")).toBeVisible()
    await expect(page.getByRole("button", { name: "Copiar código PIX", exact: true })).toBeVisible()

    expect(state.createRequests).toHaveLength(1)
    expect(state.createRequests[0]).toMatchObject({ cycle: "monthly", termsAccepted: true })
    await runResponsiveChecks(page)
  })

  test("pagamento confirmado mostra Assinatura reativada com CTA para o dashboard", async ({ context, page }) => {
    const state = await openBillingGrace(context, page)

    await page.goto(`/pagamento/${E2E_MASTER_SUPABASE_ID}`)
    await page.getByRole("button", { name: "Continuar" }).click()
    await page.getByRole("button", { name: "Continuar" }).click()
    await page.getByRole("button", { name: "Gerar QR Code PIX" }).click()
    await expect(page.getByText(PIX_CODE)).toBeAttached()

    // O banco confirma depois do PIX gerado; a tela pega o status na próxima consulta automática.
    state.status = "completed"
    await expect(page.getByRole("heading", { name: "Assinatura reativada" })).toBeVisible({ timeout: 15_000 })
    await expect(page.getByText("Você será levado ao Corretor Studio em 5 s.")).toBeVisible()
    await expect(page.getByRole("link", { name: "Ir agora" })).toHaveAttribute(
      "href",
      `/${E2E_MASTER_SUPABASE_ID}/dashboard`,
    )
    await runResponsiveChecks(page)
  })
})

test.describe("acesso ao checkout de regularização", () => {
  test.setTimeout(60_000)

  test("sem sessão, leva ao login e devolve para o checkout", async ({ page }) => {
    await page.goto(`/pagamento/${E2E_MASTER_SUPABASE_ID}`, { waitUntil: "domcontentloaded" })

    await expect(page).toHaveURL(/\/sign-in\?next=/)
    expect(decodeURIComponent(new URL(page.url()).searchParams.get("next") ?? "")).toBe(
      `/pagamento/${E2E_MASTER_SUPABASE_ID}`,
    )
  })

  test("o dono da conta vê o checkout com cabeçalho e sem a sidebar da conta", async ({ context, page }) => {
    await injectE2eAuthCookie(context)

    await page.goto(`/pagamento/${E2E_MASTER_SUPABASE_ID}`, { waitUntil: "domcontentloaded" })

    await expect(page).toHaveURL(new RegExp(`/pagamento/${E2E_MASTER_SUPABASE_ID}$`))
    await expect(page.getByRole("button", { name: "Sair" })).toBeVisible()
    await expect(page.getByText("Navegação", { exact: true })).toHaveCount(0)
  })

  test("quem não é o dono da conta volta para o próprio dashboard", async ({ context, page }) => {
    await injectE2eAuthCookie(context)

    await page.goto(`/pagamento/${randomUUID()}`, { waitUntil: "domcontentloaded" })

    await expect(page).toHaveURL(new RegExp(`/${E2E_MASTER_SUPABASE_ID}/dashboard`))
  })

  test("cenário Lais Querqui: mensal a R$ 69,90 no PIX com time adicional e preços normais no cartão e demais prazos", async ({
    context,
    page,
  }) => {
    await injectE2eAuthCookie(context)
    await context.addInitScript(
      ({ supabaseId, version }: { supabaseId: string; version: string }) => {
        window.localStorage.setItem(`whats-new:seen:${version}:${supabaseId}`, "true")
      },
      { supabaseId: E2E_MASTER_SUPABASE_ID, version: WHATS_NEW_VERSION },
    )

    const teams = [
      { id: "team-ll", name: "LL Corretora" },
      { id: "team-pv", name: "Pós Venda" },
    ]
    const billedTeams = [{ id: "team-pv", name: "Pós Venda" }]
    const periodStart = "2026-12-04T03:00:00.000Z"

    await page.route("**/api/**/billing-grace-payment**", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: envelope({
          cycles: [
            {
              cycle: "monthly",
              label: "Mensal",
              months: 1,
              periodStart,
              periodEnd: "2027-01-04T03:00:00.000Z",
              planPixTotal: 69.9,
              planCardTotal: 116.83,
              maxInstallments: 1,
              unlimitedUsers: true,
              billedUsers: [],
              accountUsers: [],
              accountTeams: teams,
              billedTeams,
              extraUserPrice: 19.9,
              extraTeamPrice: 29.9,
              extraUsersTotal: 0,
              extraTeamsTotal: 29.9,
              pixTotal: 99.8,
              cardTotal: 146.73,
              losesUnlimitedUsers: false,
            },
            {
              cycle: "quarterly",
              label: "Trimestral",
              months: 3,
              periodStart,
              periodEnd: "2027-03-04T03:00:00.000Z",
              planPixTotal: 299.7,
              planCardTotal: 314.7,
              maxInstallments: 3,
              unlimitedUsers: true,
              billedUsers: [],
              accountUsers: [],
              accountTeams: teams,
              billedTeams,
              extraUserPrice: 19.9,
              extraTeamPrice: 29.9,
              extraUsersTotal: 0,
              extraTeamsTotal: 29.9,
              pixTotal: 329.6,
              cardTotal: 344.6,
              losesUnlimitedUsers: false,
            },
            {
              cycle: "semiannual",
              label: "Semestral",
              months: 6,
              periodStart,
              periodEnd: "2027-06-04T03:00:00.000Z",
              planPixTotal: 539.4,
              planCardTotal: 566.4,
              maxInstallments: 6,
              unlimitedUsers: true,
              billedUsers: [],
              accountUsers: [],
              accountTeams: teams,
              billedTeams,
              extraUserPrice: 19.9,
              extraTeamPrice: 29.9,
              extraUsersTotal: 0,
              extraTeamsTotal: 29.9,
              pixTotal: 569.3,
              cardTotal: 596.3,
              losesUnlimitedUsers: false,
            },
            {
              cycle: "annual",
              label: "Anual",
              months: 12,
              periodStart,
              periodEnd: "2027-12-04T03:00:00.000Z",
              planPixTotal: 958.8,
              planCardTotal: 1006.8,
              maxInstallments: 12,
              unlimitedUsers: true,
              billedUsers: [],
              accountUsers: [],
              accountTeams: teams,
              billedTeams,
              extraUserPrice: 19.9,
              extraTeamPrice: 29.9,
              extraUsersTotal: 0,
              extraTeamsTotal: 29.9,
              pixTotal: 988.7,
              cardTotal: 1036.7,
              losesUnlimitedUsers: false,
            },
          ],
          currentCycle: "monthly",
          hasUnlimitedUsers: true,
          expiresAt: new Date(Date.now() + 600_000).toISOString(),
          cardCheckout: {
            publicKey: "pk_test_lais",
            payer: {
              name: "Lais Querqui",
              email: "lais@llcorretora.com.br",
              taxId: "12345678909",
              cellphone: "11999999999",
            },
          },
        }),
      })
    })

    await page.goto(`/pagamento/${E2E_MASTER_SUPABASE_ID}`, { waitUntil: "domcontentloaded" })

    await expect(page.getByRole("heading", { name: "Renove sua assinatura" })).toBeVisible()
    await expect(page.getByText("Plano Mensal", { exact: true })).toBeVisible()
    await expect(page.getByText("R$ 69,90").first()).toBeVisible()
    await expect(page.getByText("LL Corretora")).toBeVisible()
    await expect(page.getByText("Pós Venda")).toBeVisible()
    await expect(page.getByText("R$ 299,70")).toBeVisible()
    await expect(page.getByText("R$ 539,40")).toBeVisible()
    await expect(page.getByText("R$ 958,80")).toBeVisible()
    await expect(page.locator("aside").getByText("R$ 116,83")).toBeVisible()
    await expect(page.locator("aside").getByText("R$ 99,80").last()).toBeVisible()

    await page.getByRole("radio", { name: /Cartão de crédito/i }).click()
    await expect(page.locator("aside").getByText("R$ 116,83").last()).toBeVisible()
    await expect(page.locator("aside").getByText("+ R$ 29,90")).toBeVisible()
    await expect(page.locator("aside").getByText("R$ 146,73").last()).toBeVisible()
    if (process.env.CAPTURE_PRINTS === "1") {
      await page.setViewportSize({ width: 1440, height: 900 })
      await page.screenshot({ path: ".playwright-prints/checkout-lais-cartao.png", fullPage: true })
    }

    await page.getByRole("radio", { name: /PIX/i }).click()
    await expect(page.locator("aside").getByText("R$ 69,90").last()).toBeVisible()
    await expect(page.locator("aside").getByText("+ R$ 29,90")).toBeVisible()
    await expect(page.locator("aside").getByText("R$ 99,80").last()).toBeVisible()
    if (process.env.CAPTURE_PRINTS === "1") {
      await page.setViewportSize({ width: 1440, height: 900 })
      await page.screenshot({ path: ".playwright-prints/checkout-lais-pix.png", fullPage: true })
    }

    await runResponsiveChecks(page)
  })
})

const SUPPORT_EMAILS = [
  "matheuswillock@gmail.com",
  "bruno@onsidemarketing.com.br",
  "dtaytson@gmail.com",
  "bgeovanaa234@gmail.com",
  "thuane@onsidemarketing.com.br",
  "marketing@onsidemarketing.com.br",
  "dudagora@gmail.com",
] as const

test.describe("cálculo de usuários adicionais e exclusão de suporte (DB real)", () => {
  const createdProfileIds: string[] = []
  let masterSupabaseId = ""
  let masterEmail = ""

  test.beforeAll(async () => {
    const prisma = getPrisma()
    masterSupabaseId = randomUUID()
    masterEmail = `e2e.renewal.${randomUUID().slice(0, 8)}@corretora.com.br`

    const crmProduct = await prisma.backofficeProduct.findFirstOrThrow({
      where: { isActive: true, featureSlugs: { has: "crm" } },
    })

    const master = await prisma.profile.create({
      data: {
        email: masterEmail,
        supabaseId: masterSupabaseId,
        fullName: "Corretora Teste Renovação",
        cpfCnpj: "52998224725",
        phone: "11999998888",
        isMaster: true,
        hasUnlimitedUsers: true,
        subscriptionCycle: "annual",
        subscriptionStatus: "past_due",
        subscriptionNextDueDate: new Date(Date.now() - 5 * 86_400_000),
      },
    })
    createdProfileIds.push(master.id)

    const team = await prisma.team.create({
      data: { name: "Time Matriz", masterId: master.id, isDefault: true },
    })
    await prisma.teamMember.create({ data: { teamId: team.id, profileId: master.id, role: "manager" } })
    await prisma.profile.update({ where: { id: master.id }, data: { activeTeamId: team.id } })
    await prisma.profileSubscription.create({
      data: {
        profileId: master.id,
        productId: crmProduct.id,
        subscriptionStatus: "past_due",
        subscriptionCycle: "annual",
        subscriptionNextDueDate: new Date(Date.now() - 5 * 86_400_000),
      },
    })

    const ana = await prisma.profile.create({
      data: {
        email: `ana.${randomUUID().slice(0, 6)}@corretora.com.br`,
        fullName: "Ana Operadora",
        role: "operator",
      },
    })
    const clara = await prisma.profile.create({
      data: {
        email: `clara.${randomUUID().slice(0, 6)}@corretora.com.br`,
        fullName: "Clara Backoffice",
        role: "backoffice",
      },
    })
    createdProfileIds.push(ana.id, clara.id)
    await prisma.teamMember.createMany({
      data: [
        { teamId: team.id, profileId: ana.id, role: "operator" },
        { teamId: team.id, profileId: clara.id, role: "backoffice" },
      ],
    })

    const boEmail = `joao.${randomUUID().slice(0, 6)}@corretorstudio.com.br`
    const boProfile = await prisma.profile.create({
      data: { email: boEmail, fullName: "Joao Suporte Interno", role: "backoffice" },
    })
    createdProfileIds.push(boProfile.id)
    await prisma.backofficeUser.create({
      data: { profileId: boProfile.id, email: boEmail, fullAccess: true, isActive: true },
    })
    await prisma.teamMember.create({ data: { teamId: team.id, profileId: boProfile.id, role: "manager" } })

    for (const supportEmail of SUPPORT_EMAILS) {
      const existing = await prisma.profile.findUnique({ where: { email: supportEmail } })
      const supportProfile =
        existing ??
        (await prisma.profile.create({
          data: { email: supportEmail, fullName: `Suporte ${supportEmail.split("@")[0]}`, role: "operator" },
        }))
      if (!existing) createdProfileIds.push(supportProfile.id)
      await prisma.teamMember.create({ data: { teamId: team.id, profileId: supportProfile.id, role: "operator" } })
    }
  })

  test.afterAll(async () => {
    const prisma = getPrisma()
    if (createdProfileIds.length > 0) {
      await prisma.teamMember.deleteMany({
        where: {
          OR: [
            { profileId: { in: createdProfileIds } },
            { team: { masterId: { in: createdProfileIds } } },
          ],
        },
      })
      await prisma.backofficeUser.deleteMany({ where: { profileId: { in: createdProfileIds } } })
      await prisma.profileSubscription.deleteMany({ where: { profileId: { in: createdProfileIds } } })
      await prisma.team.deleteMany({ where: { masterId: { in: createdProfileIds } } })
      await prisma.profile.deleteMany({ where: { id: { in: createdProfileIds } } })
    }
    await disconnectPrisma()
  })

  test("não exibe nem cobra usuários de suporte e mantém ciclo anual com usuários ilimitados", async ({ context, page }) => {
    test.setTimeout(120_000)
    await injectE2eAuthCookie(context, { supabaseId: masterSupabaseId, email: masterEmail })
    await context.addInitScript(
      ({ supabaseId, version }: { supabaseId: string; version: string }) => {
        window.localStorage.setItem(`whats-new:seen:${version}:${supabaseId}`, "true")
      },
      { supabaseId: masterSupabaseId, version: WHATS_NEW_VERSION },
    )
    await page.setViewportSize({ width: 1280, height: 900 })

    await page.goto(`/pagamento/${masterSupabaseId}`, { waitUntil: "domcontentloaded" })
    await expect(page.getByRole("heading", { name: "Renove sua assinatura" })).toBeVisible({ timeout: 30_000 })

    // Na conta vinda do ciclo anual, seleciona Mensal para conferir usuários adicionais cobráveis
    await page.getByRole("radio", { name: /Mensal/i }).click()
    const renewalItems = page.getByRole("region", { name: "O que está sendo renovado" })
    const orderSummary = page.getByRole("complementary", { name: "Resumo do pedido" })
    await expect(renewalItems.getByText("Usuários adicionais (2)")).toBeVisible()
    await expect(renewalItems.getByRole("checkbox", { name: /Ana Operadora/i })).toBeVisible()
    await expect(renewalItems.getByRole("checkbox", { name: /Clara Backoffice/i })).toBeVisible()
    await expect(orderSummary.getByText("Usuários adicionais (2)")).toBeVisible()

    // Nenhum usuário de suporte (backoffice/corretorstudio ou lista explícita) aparece no checkout
    await expect(renewalItems.getByText("Joao Suporte Interno")).toHaveCount(0)
    await expect(renewalItems.getByText(/@corretorstudio\.com\.br/i)).toHaveCount(0)
    for (const supportEmail of SUPPORT_EMAILS) {
      await expect(renewalItems.getByText(supportEmail)).toHaveCount(0)
    }

    const screenshotDir = process.env.BILLING_GRACE_SCREENSHOT_DIR?.trim()
    if (screenshotDir) {
      await page.screenshot({ path: join(screenshotDir, "checkout-renovacao-mensal.png"), fullPage: true })
    }

    // Desmarcar 1 usuário adicional atualiza a contagem e o valor
    await renewalItems.getByRole("checkbox", { name: /Ana Operadora/i }).uncheck()
    await expect(renewalItems.getByText("Usuários adicionais (1)")).toBeVisible()
    await expect(orderSummary.getByText("Usuários adicionais (1)")).toBeVisible()
    if (screenshotDir) {
      await page.screenshot({ path: join(screenshotDir, "checkout-renovacao-mensal-desmarcado.png"), fullPage: true })
    }
    await renewalItems.getByRole("checkbox", { name: /Ana Operadora/i }).check()

    // Ciclo anual continua com usuários ilimitados
    await page.getByRole("radio", { name: /Anual/i }).click()
    await expect(renewalItems.getByText("Usuários ilimitados incluídos neste prazo, sem cobrança por usuário.")).toBeVisible()
    await expect(orderSummary.getByText(/Usuários adicionais/i)).toHaveCount(0)
    if (screenshotDir) {
      await page.screenshot({ path: join(screenshotDir, "checkout-renovacao-anual.png"), fullPage: true })
    }

    await runResponsiveChecks(page)
  })
})
