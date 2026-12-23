/**
 * app/[supabaseId]/email/configuracoes/page.tsx
 *
 * Instruções DNS do domínio personalizado: alertas por seção enquanto o
 * registro não é verificado, menu de instruções (copiar texto/prompt) e envio
 * por e-mail. Os registros DNS vêm de API externa de provedor — em E2E a rota
 * de records/verify/envio é interceptada (mesmo padrão do promote-to-lead no
 * radar.spec), com o estado do domínio seedado de verdade no banco.
 */

import { expect, test, type Page } from "@playwright/test"
import { WHATS_NEW_VERSION } from "@/components/whats-new-modal"
import { injectE2eAuthCookie } from "../../fixtures/auth"
import { E2E_MASTER_SUPABASE_ID } from "../../support/e2e-ids"
import { disconnectPrisma, findE2eMasterProfile, getPrisma } from "../../support/db"
import { runResponsiveChecks } from "../../support/responsive"

const DOMAIN_NAME = "mail.e2e-corretor.com.br"
const DOMAIN_ID = "e2e-dom-instrucoes-dns"

const MOCK_DNS_RECORDS = [
  {
    record: "DKIM",
    type: "TXT",
    name: "resend._domainkey",
    value: "p=MIGfMA0ChaveDkimE2EInstrucoes",
    ttl: "Auto",
    status: "pending",
  },
  {
    record: "SPF",
    type: "MX",
    name: "send",
    value: "feedback-smtp.us-east-1.amazonses.com",
    priority: 10,
    ttl: "Auto",
    status: "pending",
  },
  {
    record: "SPF",
    type: "TXT",
    name: "send",
    value: "v=spf1 include:amazonses.com ~all",
    ttl: "Auto",
    status: "pending",
  },
  {
    record: "Tracking",
    type: "CNAME",
    name: "links",
    value: "custom-tracking.e2e-provider.com",
    ttl: "Auto",
    status: "not_started",
  },
]

/**
 * A hospedagem é resolvida no servidor por DNS-over-HTTPS a partir dos NS do
 * domínio. Em E2E a resolução entra pelo mesmo ponto que os registros: a rota
 * de `records` já é interceptada, então o `dnsProvider` do payload é a costura.
 */
const MOCK_DNS_PROVIDER = {
  name: "HostGator",
  nameservers: ["ns1158.hostgator.com.br", "ns1159.hostgator.com.br"],
}

function domainRecordsPayload(
  dnsProvider: { name: string | null; nameservers: string[] } | null = MOCK_DNS_PROVIDER,
) {
  return {
    isValid: true,
    successMessages: [],
    errorMessages: [],
    result: {
      domainId: DOMAIN_ID,
      domainName: DOMAIN_NAME,
      status: "pending",
      region: "us-east-1",
      dnsProvider,
      connectedAt: new Date().toISOString(),
      openTracking: true,
      clickTracking: true,
      trackingSubdomain: "links",
      records: MOCK_DNS_RECORDS,
      events: [],
    },
  }
}

async function resolveE2eTeamId(): Promise<string> {
  const profile = await findE2eMasterProfile()
  if (!profile?.activeTeamId) {
    throw new Error("Seed E2E sem time ativo — rode `bun run db:seed:e2e`")
  }
  return profile.activeTeamId
}

async function seedConnectedDomain(
  status: "pending" | "verified" = "pending",
  clickTracking = true,
): Promise<void> {
  const teamId = await resolveE2eTeamId()
  const domainFields = {
    resendDomainId: DOMAIN_ID,
    resendDomainName: DOMAIN_NAME,
    resendDomainStatus: status,
    resendDomainRegion: "us-east-1",
    resendDomainConnectedAt: new Date(),
    resendOpenTracking: true,
    resendClickTracking: clickTracking,
  }
  await getPrisma().emailTeamSettings.upsert({
    where: { teamId },
    update: domainFields,
    create: { teamId, ...domainFields },
  })
}

/** Registros todos verificados — usado para validar a configuração após o DNS. */
const VERIFIED_DNS_RECORDS = MOCK_DNS_RECORDS.map((record) => ({
  ...record,
  status: "verified",
}))

function verifiedDomainRecordsPayload() {
  return {
    isValid: true,
    successMessages: [],
    errorMessages: [],
    result: {
      domainId: DOMAIN_ID,
      domainName: DOMAIN_NAME,
      status: "verified",
      region: "us-east-1",
      dnsProvider: MOCK_DNS_PROVIDER,
      connectedAt: new Date().toISOString(),
      openTracking: true,
      clickTracking: false,
      trackingSubdomain: "links",
      records: VERIFIED_DNS_RECORDS,
      events: [],
    },
  }
}

async function clearConnectedDomain(): Promise<void> {
  const teamId = await resolveE2eTeamId()
  await getPrisma().emailTeamSettings.updateMany({
    where: { teamId },
    data: {
      resendDomainId: null,
      resendDomainName: null,
      resendDomainStatus: null,
      resendDomainRegion: null,
      resendDomainConnectedAt: null,
    },
  })
}

async function mockDomainRecordsRoute(
  page: Page,
  dnsProvider: { name: string | null; nameservers: string[] } | null = MOCK_DNS_PROVIDER,
): Promise<void> {
  await page.route("**/email/settings/domain/records**", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(domainRecordsPayload(dnsProvider)),
    }),
  )
}

/**
 * Coluna do grid de resumo do card (Criado / Status / Hospedagem / Região).
 * Escopado no grid de propósito: "Status" também é cabeçalho da tabela de
 * registros DNS logo abaixo, e um `getByText` solto casa as duas coisas.
 */
function domainField(page: Page, label: string) {
  return page
    .locator("div.grid")
    .filter({ has: page.getByText("Hospedagem", { exact: true }) })
    .first()
    .locator("> div")
    .filter({ has: page.getByText(label, { exact: true }) })
}

async function gotoEmailSettings(page: Page): Promise<void> {
  await page.goto(`/${E2E_MASTER_SUPABASE_ID}/email/configuracoes`, {
    waitUntil: "domcontentloaded",
  })
  await expect(page.getByRole("heading", { name: "Configurações de E-mail" })).toBeVisible({
    timeout: 30_000,
  })
}

async function openDomainActionsMenu(page: Page): Promise<void> {
  await expect(page.getByText(DOMAIN_NAME, { exact: true })).toBeVisible({ timeout: 30_000 })
  await page.getByRole("button", { name: "Ações do domínio" }).click()
}

/**
 * Serial de propósito (achado codex PR #1173): todos os testes deste arquivo
 * mutam a MESMA linha `emailTeamSettings` do master E2E — a settings é única
 * por time, então não há isolamento possível por dado. Com `fullyParallel` +
 * 2 workers, seed/clear concorrentes flakaram a primeira run do CI do #1173.
 * Trade-off conhecido do serial: um retry reroda o grupo inteiro.
 */
test.describe.configure({ mode: "serial" })

test.describe("app/[supabaseId]/email/configuracoes", () => {
  test.setTimeout(90_000)

  test.beforeEach(async ({ context }) => {
    const profile = await findE2eMasterProfile()
    expect(profile, "Seed E2E ausente — rode `bun run db:seed:e2e`").not.toBeNull()
    await injectE2eAuthCookie(context)
    await context.addInitScript(
      ({ version, supabaseId }: { version: string; supabaseId: string }) => {
        window.localStorage.setItem(`whats-new:seen:${version}:${supabaseId}`, "true")
      },
      { version: WHATS_NEW_VERSION, supabaseId: E2E_MASTER_SUPABASE_ID },
    )
  })

  test.afterAll(async () => {
    await disconnectPrisma()
  })

  test("carrega configurações de e-mail autenticado e passa nas checagens responsivas", async ({
    page,
  }) => {
    await clearConnectedDomain()
    await gotoEmailSettings(page)
    await expect(page.getByText("Acesso não liberado")).toHaveCount(0)

    // Recarrega a página no passo de reduced-motion — asserts de estado vêm antes.
    await runResponsiveChecks(page)
  })

  test.describe("com domínio conectado aguardando DNS", () => {
    test.beforeEach(async () => {
      await seedConnectedDomain()
    })

    test.afterEach(async () => {
      await clearConnectedDomain()
    })

    test("mostra alerta destrutivo por seção pendente e reinicia a verificação", async ({
      page,
    }) => {
      let verifyRequested = false
      await page.route("**/email/settings/domain/records**", (route) => {
        const payload = domainRecordsPayload()
        payload.result.status = verifyRequested ? "failed" : "pending"
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify(payload),
        })
      })
      await page.route("**/email/settings/domain/verify**", (route) => {
        verifyRequested = true
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            isValid: true,
            successMessages: ["Verificação iniciada"],
            errorMessages: [],
            result: { status: "pending" },
          }),
        })
      })

      await gotoEmailSettings(page)

      // Os alertas de DNS ausente só ficam visíveis depois que a verificação é
      // iniciada; isso evita alertar sobre registros antes da primeira consulta.
      const verifyButton = page.getByRole("button", { name: "Verificar DNS", exact: true })
      await expect(verifyButton).toBeVisible({ timeout: 30_000 })
      await expect(verifyButton).toBeEnabled()
      await verifyButton.click()
      await expect(
        page
          .getByText("Verificação iniciada. A tela será atualizada quando o DNS responder.")
          .last(),
      ).toBeVisible()

      const spfAlert = page
        .getByRole("alert")
        .filter({ hasText: "Registros de envio (SPF) não encontrados" })
      await expect(spfAlert).toBeVisible({ timeout: 30_000 })
      await expect(spfAlert).toContainText("Sem eles o disparo não é liberado")

      const dkimAlert = page
        .getByRole("alert")
        .filter({ hasText: "Registro de verificação do domínio (DKIM) não encontrado" })
      await expect(dkimAlert).toBeVisible()
      await expect(dkimAlert).toContainText("confirmar a propriedade do domínio")

      // Medido, não julgado: destrutivo tem `text-destructive` na raiz do alert.
      const spfAlertClasses = (await spfAlert.getAttribute("class")) ?? ""
      expect(spfAlertClasses).toContain("text-destructive")

      const trackingAlert = page
        .getByRole("alert")
        .filter({ hasText: "Registro de tracking pendente" })
      await expect(trackingAlert).toBeVisible()
      const trackingAlertClasses = (await trackingAlert.getAttribute("class")) ?? ""
      expect(trackingAlertClasses).not.toContain("text-destructive")

      const restartButtons = page.getByRole("button", { name: "Reiniciar verificação" })
      await expect(restartButtons).toHaveCount(2)
      await restartButtons.first().click()
      await expect(
        page
          .getByText("Verificação iniciada. A tela será atualizada quando o DNS responder.")
          .last(),
      ).toBeVisible()
      expect(verifyRequested).toBe(true)
    })

    test("mostra a hospedagem de DNS e mantém o badge de status do tamanho do texto", async ({
      page,
    }) => {
      await mockDomainRecordsRoute(page)
      await gotoEmailSettings(page)

      const hostingField = domainField(page, "Hospedagem")
      await expect(hostingField).toContainText("HostGator", { timeout: 30_000 })

      // Medido, não julgado: o badge é filho de `flex flex-col`, que estica por
      // `align-items: stretch`. A regressão aparece como badge da largura da
      // coluna inteira, não como texto errado.
      const statusBadge = domainField(page, "Status").locator('[data-slot="badge"]')
      await expect(statusBadge).toHaveText("Pendente")

      const statusColumn = domainField(page, "Status")
      const badgeBox = await statusBadge.boundingBox()
      const columnBox = await statusColumn.boundingBox()
      expect(badgeBox, "badge de status sem caixa renderizada").not.toBeNull()
      expect(columnBox, "coluna de status sem caixa renderizada").not.toBeNull()
      expect(badgeBox!.width).toBeLessThan(columnBox!.width)

      const badgeContentWidth = await statusBadge.evaluate((element) => {
        const range = document.createRange()
        range.selectNodeContents(element)
        const style = getComputedStyle(element)
        const padding = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight)
        const border = parseFloat(style.borderLeftWidth) + parseFloat(style.borderRightWidth)
        return range.getBoundingClientRect().width + padding + border
      })
      // Tolerância de 1px: arredondamento de subpixel do layout, não folga.
      expect(badgeBox!.width).toBeLessThanOrEqual(badgeContentWidth + 1)
    })

    test("mostra os nameservers crus quando a hospedagem não está no mapa", async ({ page }) => {
      await mockDomainRecordsRoute(page, {
        name: null,
        nameservers: ["ns1.provedor-local.example", "ns2.provedor-local.example"],
      })
      await gotoEmailSettings(page)

      const hostingField = domainField(page, "Hospedagem")
      await expect(hostingField).toContainText("Não identificado", { timeout: 30_000 })
      await expect(hostingField).toContainText("ns1.provedor-local.example")
    })

    test("mantém a tela intacta quando a resolução de hospedagem falha", async ({ page }) => {
      await mockDomainRecordsRoute(page, null)
      await page.route("**/email/settings/domain/verify**", (route) =>
        route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            isValid: true,
            successMessages: ["Verificação iniciada"],
            errorMessages: [],
            result: { status: "pending" },
          }),
        }),
      )
      await gotoEmailSettings(page)

      // Degradação silenciosa: o campo mostra "—" e o resto do card segue igual.
      await expect(domainField(page, "Hospedagem")).toContainText("—", { timeout: 30_000 })
      await expect(page.getByText(DOMAIN_NAME, { exact: true })).toBeVisible()
      const verifyButton = page.getByRole("button", { name: "Verificar DNS", exact: true })
      await expect(verifyButton).toBeEnabled()
      await verifyButton.click()
      await expect(
        page.getByRole("alert").filter({ hasText: "Registros de envio (SPF) não encontrados" }),
      ).toBeVisible()
    })

    test("copia instruções em texto puro geradas dos registros reais", async ({
      page,
      context,
    }) => {
      await context.grantPermissions(["clipboard-read", "clipboard-write"])
      await mockDomainRecordsRoute(page)
      await gotoEmailSettings(page)

      await openDomainActionsMenu(page)
      await page.getByRole("menuitem", { name: "Copiar instruções" }).click()
      await expect(page.getByText("Instruções copiadas")).toBeVisible()

      const copiedText = await page.evaluate(() => navigator.clipboard.readText())
      expect(copiedText).toContain(
        `Registros DNS para verificação do domínio ${DOMAIN_NAME} no Corretor Studio`,
      )
      // Hospedagem identificada entra na narrativa: o operador sabe qual painel abrir.
      expect(copiedText).toContain(
        `Cadastre os registros abaixo no painel da HostGator, hospedagem de DNS do domínio ${DOMAIN_NAME}:`,
      )
      for (const record of MOCK_DNS_RECORDS) {
        expect(copiedText).toContain(record.value)
        expect(copiedText).toContain(`Nome: ${record.name}`)
      }
      expect(copiedText).toContain("Prioridade: 10")
      expect(copiedText).toContain("nuvem laranja")
      expect(copiedText).not.toMatch(/Resend/)
    })

    test("copia prompt para agente de IA com persona e regras", async ({ page, context }) => {
      await context.grantPermissions(["clipboard-read", "clipboard-write"])
      await mockDomainRecordsRoute(page)
      await gotoEmailSettings(page)

      await openDomainActionsMenu(page)
      await page.getByRole("menuitem", { name: "Copiar como prompt de IA" }).click()
      await expect(page.getByText("Prompt copiado")).toBeVisible()

      const copiedPrompt = await page.evaluate(() => navigator.clipboard.readText())
      expect(copiedPrompt).toContain(
        `Você tem acesso ao painel da HostGator, hospedagem de DNS do domínio ${DOMAIN_NAME}.`,
      )
      expect(copiedPrompt).toContain("nuvem laranja")
      expect(copiedPrompt).toContain("um a um")
      for (const record of MOCK_DNS_RECORDS) {
        expect(copiedPrompt).toContain(record.value)
      }
      expect(copiedPrompt).not.toMatch(/Resend/)
    })

    test("envia instruções por e-mail com validação e lock de request", async ({ page }) => {
      await mockDomainRecordsRoute(page)
      const sendRequests: Array<Record<string, unknown>> = []
      await page.route("**/email/settings/domain/send-dns-instructions**", (route) => {
        sendRequests.push(route.request().postDataJSON() as Record<string, unknown>)
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            isValid: true,
            successMessages: ["Instruções enviadas para hospedagem@cliente.com.br"],
            errorMessages: [],
            result: { recipientEmail: "hospedagem@cliente.com.br" },
          }),
        })
      })

      await gotoEmailSettings(page)
      await openDomainActionsMenu(page)
      await page.getByRole("menuitem", { name: "Enviar por e-mail" }).click()

      await expect(
        page.getByRole("heading", { name: "Enviar instruções por e-mail" }),
      ).toBeVisible()

      const emailInput = page.getByLabel("E-mail do responsável técnico")
      await emailInput.fill("nao-e-email")
      await page.getByRole("button", { name: "Enviar instruções" }).click()
      await expect(
        page.getByText("Informe um e-mail válido para receber as instruções"),
      ).toBeVisible()
      expect(sendRequests).toHaveLength(0)

      await emailInput.fill("hospedagem@cliente.com.br")
      await page.getByRole("button", { name: "Enviar instruções" }).click()
      await expect(
        page.getByText("Instruções enviadas para hospedagem@cliente.com.br"),
      ).toBeVisible()

      // O cliente manda só o destinatário — conteúdo é reconstruído no servidor.
      expect(sendRequests).toEqual([{ recipientEmail: "hospedagem@cliente.com.br" }])

      await expect(page.getByRole("heading", { name: "Enviar instruções por e-mail" })).toHaveCount(
        0,
      )
    })

    test("toggle de cliques fica disponível antes da verificação do DNS", async ({ page }) => {
      await mockDomainRecordsRoute(page)
      await gotoEmailSettings(page)

      await expect(page.getByText(DOMAIN_NAME, { exact: true })).toBeVisible({ timeout: 30_000 })
      await page.getByRole("button", { name: /Configurar|Alterar/ }).click()

      await expect(
        page.getByRole("heading", { name: "Configurar métricas de tracking" }),
      ).toBeVisible()

      const clickSwitch = page.locator("#click-tracking-switch")
      await expect(clickSwitch).toBeEnabled()
      await expect(
        page.getByText("O rastreio de cliques fica disponível assim que o domínio", {
          exact: false,
        }),
      ).toBeVisible()
    })
  })

  test.describe("com domínio verificado e CNAME de Tracking resolvendo", () => {
    test.beforeEach(async () => {
      await seedConnectedDomain("verified", false)
    })

    test.afterEach(async () => {
      await clearConnectedDomain()
    })

    test("liga o rastreio de cliques e envia clickTracking: true para a rota de tracking", async ({
      page,
    }) => {
      await page.route("**/email/settings/domain/records**", (route) =>
        route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify(verifiedDomainRecordsPayload()),
        }),
      )

      const trackingRequests: Array<Record<string, unknown>> = []
      await page.route("**/email/settings/domain/tracking**", (route) => {
        trackingRequests.push(route.request().postDataJSON() as Record<string, unknown>)
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            isValid: true,
            successMessages: ["Métricas de tracking configuradas."],
            errorMessages: [],
            result: {
              domainId: DOMAIN_ID,
              domainName: DOMAIN_NAME,
              status: "verified",
              region: "us-east-1",
              openTracking: true,
              clickTracking: true,
              trackingSubdomain: "links",
              records: VERIFIED_DNS_RECORDS,
            },
          }),
        })
      })

      await gotoEmailSettings(page)
      await expect(page.getByText(DOMAIN_NAME, { exact: true })).toBeVisible({ timeout: 30_000 })
      await page.getByRole("button", { name: /Configurar|Alterar/ }).click()

      await expect(
        page.getByRole("heading", { name: "Configurar métricas de tracking" }),
      ).toBeVisible()

      const clickSwitch = page.locator("#click-tracking-switch")
      await expect(clickSwitch).toBeEnabled()
      await clickSwitch.click()
      await expect(clickSwitch).toBeChecked()

      await page.getByRole("button", { name: "Salvar" }).click()
      await expect(
        page.getByRole("heading", { name: "Configurar métricas de tracking" }),
      ).toHaveCount(0)

      // O corpo enviado é o contrato: clickTracking respeitado, não descartado.
      expect(trackingRequests).toHaveLength(1)
      expect(trackingRequests[0]).toEqual({
        trackingSubdomain: "links",
        openTracking: true,
        clickTracking: true,
      })
    })

    test("mantém o diálogo aberto e restaura o toggle quando o Resend não confirma", async ({
      page,
    }) => {
      await page.route("**/email/settings/domain/records**", (route) =>
        route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify(verifiedDomainRecordsPayload()),
        }),
      )
      await page.route("**/email/settings/domain/tracking**", (route) =>
        route.fulfill({
          status: 400,
          contentType: "application/json",
          body: JSON.stringify({
            isValid: false,
            successMessages: [],
            errorMessages: [
              "O Resend não confirmou a alteração das métricas de tracking. O estado atual foi sincronizado; tente novamente.",
            ],
            result: null,
          }),
        }),
      )

      await gotoEmailSettings(page)
      await expect(page.getByText(DOMAIN_NAME, { exact: true })).toBeVisible({ timeout: 30_000 })
      await page.getByRole("button", { name: /Configurar|Alterar/ }).click()

      const dialogHeading = page.getByRole("heading", {
        name: "Configurar métricas de tracking",
      })
      const clickSwitch = page.locator("#click-tracking-switch")
      await clickSwitch.click()
      await expect(clickSwitch).toBeChecked()
      await page.getByRole("button", { name: "Salvar" }).click()

      await expect(dialogHeading).toBeVisible()
      await expect(clickSwitch).not.toBeChecked()
      await expect(page.getByText(/Resend não confirmou/)).toBeVisible()
    })
  })

  test.describe("Domínio studio", () => {
    const STUDIO_DOMAIN_HOSTNAME = "studio.e2e-corretor.com.br"

    async function seedStudioDomain(status: "pending" | "verified" | "failed"): Promise<void> {
      const teamId = await resolveE2eTeamId()
      await getPrisma().teamStudioDomain.upsert({
        where: { teamId },
        update: {
          hostname: STUDIO_DOMAIN_HOSTNAME,
          status,
          verifiedAt: status === "verified" ? new Date() : null,
        },
        create: {
          teamId,
          hostname: STUDIO_DOMAIN_HOSTNAME,
          status,
          verifiedAt: status === "verified" ? new Date() : null,
        },
      })
    }

    async function clearStudioDomain(): Promise<void> {
      const teamId = await resolveE2eTeamId()
      await getPrisma().teamStudioDomain.deleteMany({ where: { teamId } })
    }

    test.beforeEach(async () => clearStudioDomain())

    test.afterEach(async () => {
      await clearStudioDomain()
      await clearConnectedDomain()
    })

    test("exibe o domínio compartilhado e a configuração de tracking", async ({ page }) => {
      await seedConnectedDomain("verified")
      await seedStudioDomain("verified")
      await page.route("**/email/settings/studio-domain/records", (route) =>
        route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            isValid: true,
            successMessages: [],
            errorMessages: [],
            result: {
              studioDomain: {
                hostname: STUDIO_DOMAIN_HOSTNAME,
                status: "verified",
                tracking: {
                  headScripts: null,
                  bodyStartScripts: null,
                  bodyEndScripts: null,
                },
              },
              records: [
                {
                  record: "CNAME",
                  name: "studio",
                  value: "e7ec430d41e066d4.vercel-dns-017.com.",
                  status: "verified",
                },
              ],
            },
          }),
        }),
      )
      await page.goto(`/${E2E_MASTER_SUPABASE_ID}/landing-pages`, {
        waitUntil: "domcontentloaded",
      })
      await expect(page.getByRole("heading", { name: "Páginas de cotação" })).toBeVisible({
        timeout: 30_000,
      })
      await page.getByRole("button", { name: "Configurar domínio de cotação" }).click()

      await expect(page.getByText(`https://${STUDIO_DOMAIN_HOSTNAME}`)).toBeVisible()
      await expect(page.getByText("Analytics e tráfego")).toBeVisible()
      await expect(page.getByText("e7ec430d41e066d4.vercel-dns-017.com.")).toBeVisible()
      await expect(page.getByLabel("Subdomínio dos formulários")).toHaveCount(0)
    })

    test("exibe o diagnóstico DNS acionável e copia apenas o CNAME recomendado", async ({
      page,
      context,
    }) => {
      await context.grantPermissions(["clipboard-read", "clipboard-write"])
      await seedConnectedDomain("verified")
      await seedStudioDomain("pending")

      let verifyRequests = 0
      await page.route("**/email/settings/studio-domain/records", (route) =>
        route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            isValid: true,
            successMessages: [],
            errorMessages: [],
            result: {
              studioDomain: {
                hostname: STUDIO_DOMAIN_HOSTNAME,
                status: "pending",
                dnsAuditStatus: "pending",
                dnsMisconfigured: false,
                dnsReasonCode: "CNAME_NOT_FOUND",
                dnsReason: "O CNAME ainda não foi encontrado.",
                recommendedCNAME: "e7ec430d41e066d4.vercel-dns-017.com.",
                lastDnsAuditAt: "2026-10-19T12:00:00.000Z",
                lastDnsAttemptAt: "2026-10-19T11:55:00.000Z",
              },
              records: [
                {
                  record: "CNAME",
                  name: "studio",
                  value: "e7ec430d41e066d4.vercel-dns-017.com.",
                  status: "pending",
                },
              ],
            },
          }),
        }),
      )
      await page.route("**/email/settings/studio-domain", (route) => {
        if (route.request().method() === "PATCH") verifyRequests += 1
        return new Promise((resolve) =>
          setTimeout(
            () =>
              resolve(
                route.fulfill({
                  status: 200,
                  contentType: "application/json",
                  body: JSON.stringify({
                    isValid: true,
                    successMessages: ["Verificação solicitada"],
                    errorMessages: [],
                    result: { studioDomain: { status: "pending" } },
                  }),
                }),
              ),
            300,
          ),
        )
      })

      await page.goto(`/${E2E_MASTER_SUPABASE_ID}/landing-pages`, { waitUntil: "domcontentloaded" })
      await expect(page.getByRole("heading", { name: "Páginas de cotação" })).toBeVisible({
        timeout: 30_000,
      })
      await page.getByRole("button", { name: "Configurar domínio de cotação" }).click()

      await expect(page.getByText("Ação necessária", { exact: true })).toBeVisible()
      await expect(
        page.getByRole("alert").getByText("O CNAME ainda não foi encontrado.", { exact: true }),
      ).toBeVisible()
      await expect(page.getByText("Última auditoria", { exact: true })).toBeVisible()
      await expect(
        page.getByText("e7ec430d41e066d4.vercel-dns-017.com.", { exact: true }),
      ).toHaveCount(3)

      await page.getByRole("button", { name: "Copiar CNAME recomendado" }).click()
      await expect(page.getByText("CNAME recomendado copiado")).toBeVisible()
      await expect(page.evaluate(() => navigator.clipboard.readText())).resolves.toBe(
        "e7ec430d41e066d4.vercel-dns-017.com.",
      )

      const verifyButton = page.getByRole("button", { name: "Verificar DNS", exact: true })
      await verifyButton.click()
      await expect(verifyButton).toBeDisabled()
      await expect(page.getByText("Verificação do DNS solicitada")).toBeVisible()
      expect(verifyRequests).toBe(1)
    })

    test("preserva domínio verificado quando a auditoria está inconclusiva", async ({ page }) => {
      await seedConnectedDomain("verified")
      await seedStudioDomain("verified")
      await page.route("**/email/settings/studio-domain/records", (route) =>
        route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            isValid: true,
            successMessages: [],
            errorMessages: [],
            result: {
              studioDomain: {
                hostname: STUDIO_DOMAIN_HOSTNAME,
                status: "verified",
                dnsAuditStatus: "inconclusive",
                dnsMisconfigured: false,
                dnsReasonCode: "DNS_PROVIDER_UNAVAILABLE",
                dnsReason: "Não foi possível consultar o provedor DNS temporariamente.",
                recommendedCNAME: null,
                lastDnsAuditAt: "2026-10-19T12:00:00.000Z",
                lastDnsAttemptAt: "2026-10-19T12:01:00.000Z",
              },
              records: [
                {
                  record: "CNAME",
                  name: "studio",
                  value: "e7ec.vercel-dns.com.",
                  status: "verified",
                },
              ],
            },
          }),
        }),
      )

      await page.goto(`/${E2E_MASTER_SUPABASE_ID}/landing-pages`, { waitUntil: "domcontentloaded" })
      await page.getByRole("button", { name: "Configurar domínio de cotação" }).click()

      await expect(
        page
          .getByText(`https://${STUDIO_DOMAIN_HOSTNAME}`)
          .locator("..")
          .getByText("Verificado", { exact: true }),
      ).toBeVisible()
      await expect(
        page.getByText("Consulta temporariamente indisponível", { exact: true }),
      ).toBeVisible()
      await expect(
        page.getByRole("alert").getByText("Não foi possível consultar o provedor DNS temporariamente.", {
          exact: true,
        }),
      ).toBeVisible()
      await expect(page.getByRole("button", { name: "Verificar DNS", exact: true })).toHaveCount(0)
    })
  })
})
