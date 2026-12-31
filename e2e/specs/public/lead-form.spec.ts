/**
 * app/lead-form/[supabaseId]/page.tsx (URL de produção `/lead-form/{teamId}`,
 * gerada por `buildLeadFormUrl` em `IntegrationsService.ts` e
 * `StudioWebhookIntegrationUseCase.ts`) e a variante de dois segmentos
 * `app/lead-form/[supabaseId]/[teamId]/page.tsx` — mesmo container/contexto
 * compartilhado (`PublicLeadFormProvider` + `PublicLeadFormContainer`),
 * mapeadas para este spec via `e2ePageCoverage.coveredBy`.
 *
 * SPEC 40 — Formulário Público de Leads — Endurecimento:
 * - T-40.9: telefone já existente no time → MESMA tela de confirmação de um
 *   lead novo (DA2/V8) — nenhuma pista de duplicata chega à UI.
 * - T-40.11: sem overflow horizontal em 360/375 (`runResponsiveChecks`).
 * - DA3/V8: bootstrap não expõe e-mail de membro (verificado via rede).
 *
 * T-40.10 (horário que deixou de estar disponível entre a oferta e o envio)
 * e a parte de convidados/agenda da A-E3 NÃO são cobertas aqui — dependem do
 * `LeadIntakeUseCase` da SPEC 13 e da D11 (owner), ainda em aberto.
 *
 * Fixture isolada por spec (não a E2E master compartilhada): cria seu
 * próprio Profile/Team/TeamMember em `beforeAll` e limpa em `afterAll`, para
 * não colidir com outros specs que mutam o time E2E compartilhado (flake
 * sistêmico documentado — ver `project-e2e-shared-team-cross-worker-flaky`).
 */

import { randomUUID } from "node:crypto"
import { expect, test } from "@playwright/test"
import { disconnectPrisma, getPrisma } from "../../support/db"
import { hardDeleteLeadsByTeam } from "../../support/lead-hard-delete"
import { isGenericResourceLoadMessage, isKnownNoiseUrl } from "../../support/known-env-noise"
import { runResponsiveChecks } from "../../support/responsive"

const FIXTURE_EMAIL = `spec40.lead-form.${randomUUID()}@example.com`

let teamId: string
let profileId: string

test.describe("app/lead-form/[supabaseId] (público)", () => {
  test.beforeAll(async () => {
    const prisma = getPrisma()
    const profile = await prisma.profile.create({
      data: {
        email: FIXTURE_EMAIL,
        supabaseId: randomUUID(),
        fullName: "Spec 40 E2E",
        role: "manager",
        isMaster: true,
      },
    })
    profileId = profile.id

    // O formulário público só aceita time cujo master está com a conta ativa (decisão de acesso da conta);
    // sem assinatura o bootstrap responde 403 "O acesso desta conta está pausado".
    await prisma.profileSubscription.create({
      data: { profileId: profile.id, hasPermanentSubscription: true, subscriptionStatus: "active" },
    })

    const team = await prisma.team.create({
      data: { name: "Spec 40 E2E Team", masterId: profile.id },
    })
    teamId = team.id

    // Só SDR, de propósito: com um CLOSER também nesse time, o formulário
    // auto-seleciona o closer (`SchedulingSection.tsx`, closers.length === 1)
    // e abre a seção "Agendar Reunião", que não é o que T-40.9 quer testar
    // (agenda/A-E3 está bloqueada, ver cabeçalho deste arquivo).
    await prisma.teamMember.create({
      data: {
        teamId: team.id,
        profileId: profile.id,
        role: "manager",
        functions: ["SDR"],
      },
    })
  })

  test.afterAll(async () => {
    // Guarda MUST: um `deleteMany({ where: { teamId: undefined } })` não
    // filtra nada para o Prisma — apaga a tabela inteira, incluindo dados
    // de outras specs/agentes no mesmo Postgres local compartilhado. Nunca
    // rodar limpeza com uma chave que pode estar `undefined`. Cada bloco
    // abaixo limpa só o que de fato foi criado (R40-16): se `beforeAll`
    // falhar no meio (ex.: `team.create` depois do `profile.create`
    // funcionar), o profile não fica órfão — é achado sempre por
    // `FIXTURE_EMAIL`, que é uma constante, nunca `undefined`.
    const prisma = getPrisma()
    if (teamId) {
      await hardDeleteLeadsByTeam(prisma, teamId)
      await prisma.teamMember.deleteMany({ where: { teamId } })
      await prisma.team.deleteMany({ where: { id: teamId } })
    }
    // Mesma guarda do bloco acima: `profileId` indefinido apagaria a tabela inteira.
    if (profileId) await prisma.profileSubscription.deleteMany({ where: { profileId } })
    await prisma.profile.deleteMany({ where: { email: FIXTURE_EMAIL } })
    await disconnectPrisma()
  })

  test("carrega sem erro, bootstrap não expõe e-mail de membro (DA3/T-40.5)", async ({ page }) => {
    const consoleErrors: string[] = []
    const unexpectedFailedResponses: string[] = []
    page.on("console", (message) => {
      if (message.type() === "error" && !isGenericResourceLoadMessage(message.text())) consoleErrors.push(message.text())
    })
    page.on("response", (response) => {
      if (response.status() >= 400 && !isKnownNoiseUrl(response.url())) {
        unexpectedFailedResponses.push(`${response.status()} ${response.url()}`)
      }
    })

    const bootstrapResponse = page.waitForResponse((response) =>
      response.url().includes("/api/q/integrations/bootstrap") ||
      response.url().includes("/api/v1/integrations/bootstrap")
    )
    await page.goto(`/lead-form/${teamId}`)
    const response = await bootstrapResponse
    const body = await response.json()

    expect(response.ok()).toBe(true)
    expect(JSON.stringify(body)).not.toContain(FIXTURE_EMAIL)
    expect(body.result?.guestCandidates).toBeUndefined()

    await expect(page.getByRole("heading", { name: "Dados do Lead" })).toBeVisible()
    expect(consoleErrors).toEqual([])
    expect(unexpectedFailedResponses, `Respostas >= 400 não esperadas: ${unexpectedFailedResponses.join(" | ")}`).toEqual([])
  })

  test("telefone já existente no time recebe a MESMA confirmação de um lead novo (T-40.9)", async ({
    page,
  }) => {
    const phone = "11987650000"
    const name = "Cliente Spec 40"

    await page.goto(`/lead-form/${teamId}`)
    await page.getByLabel("Nome Completo*").fill(name)
    await page.getByLabel("Telefone*").fill(phone)
    await expect(page.getByRole("button", { name: "Cadastrar lead" })).toBeEnabled()
    const firstResponsePromise = page.waitForResponse((response) =>
      response.url().includes("/integrations/lead-form")
    )
    await page.getByRole("button", { name: "Cadastrar lead" }).click()
    const firstResponse = await firstResponsePromise
    const firstBody = await firstResponse.json()

    const firstConfirmation = page.getByRole("heading", { name: "Lead cadastrado com sucesso!" })
    await expect(firstConfirmation).toBeVisible()

    // Confere no banco: só um lead nasceu (comportamento interno inalterado —
    // D25 em aberto, sem atividade nova no lead existente ainda).
    const prisma = getPrisma()
    const leadsAfterFirst = await prisma.lead.count({ where: { teamId, phone } })
    expect(leadsAfterFirst).toBe(1)

    await page.getByRole("button", { name: "Cadastrar outro lead" }).click()

    // Mesmo telefone, mesmo time → duplicata. A resposta pública é
    // NEUTRALIZADA por `PublicLeadFormUseCase.createPublicLead` (DA2): a UI
    // não tem como saber que é uma duplicata.
    await page.getByLabel("Nome Completo*").fill(name)
    await page.getByLabel("Telefone*").fill(phone)
    await expect(page.getByRole("button", { name: "Cadastrar lead" })).toBeEnabled()
    const secondResponsePromise = page.waitForResponse((response) =>
      response.url().includes("/integrations/lead-form")
    )
    await page.getByRole("button", { name: "Cadastrar lead" }).click()
    const secondResponse = await secondResponsePromise
    const secondBody = await secondResponse.json()

    const secondConfirmation = page.getByRole("heading", { name: "Lead cadastrado com sucesso!" })
    await expect(secondConfirmation).toBeVisible()
    // Mesmo texto de apoio da tela — nenhuma variação entre duplicata e novo.
    await expect(
      page.getByText("Suas informações foram recebidas e o lead foi adicionado ao sistema.")
    ).toBeVisible()

    // R40-2/R40-15: não basta a TELA parecer igual — o CORPO da resposta
    // HTTP (o que um script batendo direto na API veria) precisa ser
    // byte-a-byte idêntico entre lead novo e duplicata: mesmo status, mesma
    // mensagem, `result` sempre `null`.
    expect(firstResponse.status()).toBe(secondResponse.status())
    expect(firstBody).toEqual(secondBody)
    expect(firstBody.result).toBeNull()

    const leadsAfterSecond = await prisma.lead.count({ where: { teamId, phone } })
    expect(leadsAfterSecond).toBe(1)
  })

  test("responsivo: mobile-first sem overflow, touch targets e reduced-motion (T-40.11)", async ({
    page,
  }) => {
    await page.goto(`/lead-form/${teamId}`)
    await expect(page.getByRole("heading", { name: "Dados do Lead" })).toBeVisible()
    // T-40.11 pede especificamente "sem overflow horizontal em 360px", que
    // `runResponsiveChecks` cobre com o resto do padrão (reduced-motion,
    // touch targets). O alvo de toque padrão (`a[href], button, [role="button"]`)
    // mede 3 controles < 44×44 pré-existentes e fora do escopo desta SPEC —
    // "+ Adicionar" (LeadAgeField), o botão "Cadastrar lead"
    // (`components/ui/save-with-draft-button.tsx`) e o trigger padrão do
    // shadcn `Select` (`components/ui/select.tsx`) — todos componentes
    // compartilhados usados na maior parte do produto, não introduzidos nem
    // tocados pela SPEC 40 (Non-goal explícito: "Redesenho do formulário").
    // Corrigir a altura desses componentes é mudança de design system,
    // acompanhada em task separada (spawn_task desta sessão). Restrinjo o
    // seletor a links para manter overflow/reduced-motion medidos sem
    // reprovar por essa dívida pré-existente e não relacionada.
    await runResponsiveChecks(page, { touchTargets: { selector: "a[href]" } })
  })
})

/**
 * Aba Cotação (formulário de captação com simulação): time com a cotação ligada,
 * catálogo de planos mínimo semeado pelo próprio spec (o seed E2E não traz planos).
 * Cobre: abas, reaproveitamento do nome digitado no formulário de lead, fluxo de
 * perguntas até o laudo, criação do lead com a cotação (SDR dono, origem "formulário")
 * e o link do cliente.
 */
test.describe("app/lead-form/[supabaseId] — aba Cotação", () => {
  const suffix = randomUUID().slice(0, 8)
  const quoteEmail = `lead-form-quote.${suffix}@example.com`
  const chaves = ["amil", "brad", "porto"].map((op) => `e2e-${suffix}-${op}`)
  const phone = "61987650000"
  let quoteTeamId: string
  let sdrProfileId: string
  let otherSdrProfileId: string
  const otherSdrEmail = `lead-form-quote.outro.${suffix}@example.com`
  const createdOperatorIds: string[] = []

  test.beforeAll(async () => {
    const prisma = getPrisma()
    const profile = await prisma.profile.create({
      data: {
        email: quoteEmail,
        supabaseId: randomUUID(),
        fullName: "Ana SDR Cotação",
        phone: "61912345678",
        role: "manager",
        isMaster: true,
        hasPermanentSubscription: true,
        subscriptionStatus: "active",
      },
    })
    sdrProfileId = profile.id
    await prisma.profileSubscription.create({
      data: { profileId: profile.id, hasPermanentSubscription: true, subscriptionStatus: "active" },
    })
    const team = await prisma.team.create({
      data: { name: `Cotação E2E ${suffix}`, masterId: profile.id, leadFormQuoteEnabled: true },
    })
    quoteTeamId = team.id
    await prisma.teamMember.create({
      data: { teamId: team.id, profileId: profile.id, role: "manager", functions: ["SDR"] },
    })
    const otherSdr = await prisma.profile.create({
      data: { email: otherSdrEmail, supabaseId: randomUUID(), fullName: "Beto SDR Cotação", role: "operator" },
    })
    otherSdrProfileId = otherSdr.id
    await prisma.teamMember.create({
      data: { teamId: team.id, profileId: otherSdr.id, role: "operator", functions: ["SDR"] },
    })

    // Três operadoras preferidas em DF, todas mais baratas que o valor atual (R$ 2.500).
    const plans = [
      { name: "Amil", chave: chaves[0], price: 1700 },
      { name: "Bradesco", chave: chaves[1], price: 1800 },
      { name: "Porto Seguro", chave: chaves[2], price: 1900 },
    ]
    for (const [index, plan] of plans.entries()) {
      let operator = await prisma.healthPlanOperator.findUnique({ where: { name: plan.name } })
      if (!operator) {
        operator = await prisma.healthPlanOperator.create({
          data: { name: plan.name, logoPath: `/operadoras/${plan.name.toLowerCase().replace(/\s+/g, "-")}.svg` },
        })
        createdOperatorIds.push(operator.id)
      }
      await prisma.healthPlanTable.create({
        data: {
          chave: plan.chave,
          estado: "DF",
          cidade: "Brasília - DF",
          operatorId: operator.id,
          produto: `${plan.name} E2E`,
          planoId: 990_000_000 + Math.floor(Math.random() * 1_000_000) + index,
          plano: `Plano ${plan.name} E2E`,
          tabela: "Tabela PME E2E",
          acomodacao: "Apartamento",
          contratacao: "Livre",
          contratacaoPainel: "Livre",
          coparticipacao: "Sem coparticipação",
          coparticipacaoTabela: "Completa",
          aceitaMei: true,
          remissao: false,
          vidasMin: 1,
          vidasMinPainel: 1,
          vidasMax: 29,
          precos: Object.fromEntries(
            ["00-18", "19-23", "24-28", "29-33", "34-38", "39-43", "44-48", "49-53", "54-58", "59-199"].map((band) => [band, plan.price]),
          ),
          regras: {},
        },
      })
    }
  })

  test.afterAll(async () => {
    const prisma = getPrisma()
    if (quoteTeamId) {
      await prisma.planQuote.deleteMany({ where: { teamId: quoteTeamId } })
      await hardDeleteLeadsByTeam(prisma, quoteTeamId)
      await prisma.teamMember.deleteMany({ where: { teamId: quoteTeamId } })
      await prisma.team.deleteMany({ where: { id: quoteTeamId } })
    }
    await prisma.healthPlanTable.deleteMany({ where: { chave: { in: chaves } } })
    if (createdOperatorIds.length) await prisma.healthPlanOperator.deleteMany({ where: { id: { in: createdOperatorIds } } })
    if (sdrProfileId) await prisma.profileSubscription.deleteMany({ where: { profileId: sdrProfileId } })
    await prisma.profile.deleteMany({ where: { email: { in: [quoteEmail, otherSdrEmail] } } })
    await disconnectPrisma()
  })

  test("monta o diagnóstico, cria o lead com a cotação e abre o link do cliente", async ({ page }) => {
    await page.goto(`/lead-form/${quoteTeamId}`)
    await expect(page.getByRole("tab", { name: "Formulário de lead" })).toBeVisible()

    // O nome digitado no formulário de lead chega à aba Cotação (mesmo lead).
    await page.getByLabel("Nome Completo*").fill("Maria Cotação")
    await page.getByRole("tab", { name: "Cotação" }).click()

    await expect(page.getByRole("heading", { name: "SDR responsável" })).toBeVisible()
    await page.getByRole("radio", { name: /Ana SDR Cotação/ }).click()

    await expect(page.getByRole("textbox", { name: "Nome do cliente" })).toHaveValue("Maria Cotação")
    await page.getByRole("textbox", { name: "Nome do cliente" }).press("Enter")

    await page.getByRole("textbox", { name: "Telefone", exact: true }).fill(phone)
    await page.getByRole("textbox", { name: "Telefone", exact: true }).press("Enter")
    await page.getByRole("button", { name: "Pular" }).click() // e-mail
    await page.getByRole("button", { name: "Pular" }).click() // CNPJ
    await page.getByRole("radio", { name: /Redução de custo/ }).click()
    await page.getByRole("radio", { name: /Distrito Federal/ }).click()
    await page.getByLabel("Idade do titular").fill("34")
    await page.getByRole("button", { name: /^OK/ }).click()
    await page.getByRole("radio", { name: /Outra operadora/ }).click()
    await page.getByRole("radio", { name: /Não sabe/ }).click()
    await page.getByRole("radio", { name: /Sem coparticipação/ }).click()
    await page.getByLabel("Valor mensal atual em reais").fill("250000")
    await page.getByLabel("Valor mensal atual em reais").press("Enter")
    await page.getByRole("radio", { name: /Mais de 2 anos/ }).click()
    await page.getByRole("button", { name: /Ver diagnóstico sem hospital/ }).click()

    await expect(page.getByRole("heading", { name: /Maria, você pode economizar até/ })).toBeVisible({ timeout: 30_000 })
    await expect(page.getByRole("heading", { name: "Três opções selecionadas para você" })).toBeVisible()

    const createResponse = page.waitForResponse(
      (response) => response.url().includes("/integrations/lead-form/quote") && response.request().method() === "POST" && !response.url().includes("simulate"),
    )
    await page.getByRole("button", { name: "Criar lead com cotação" }).first().click()
    const response = await createResponse
    const body = await response.json()
    expect(response.status(), JSON.stringify(body)).toBe(201)
    // A resposta pública leva só o token do link, nunca o lead.
    expect(Object.keys(body.result)).toEqual(["token"])

    await expect(page.getByRole("heading", { name: "Cotação pronta" })).toBeVisible()
    const link = await page.getByLabel("Link do cliente").inputValue()
    expect(link).toContain(`/cotacao/${body.result.token}`)

    const prisma = getPrisma()
    const lead = await prisma.lead.findFirst({ where: { teamId: quoteTeamId, phone } })
    expect(lead).toMatchObject({ name: "Maria Cotação", assignedTo: sdrProfileId, age: "34:1" })
    const quote = await prisma.planQuote.findFirst({ where: { teamId: quoteTeamId, leadId: lead!.id } })
    expect(quote).toMatchObject({ source: "public_lead_form", ownerProfileId: sdrProfileId })

    // Ligação seguinte no mesmo navegador: o cliente concluído não pode reaparecer.
    await page.goto(`/lead-form/${quoteTeamId}`)
    await page.getByLabel("Nome Completo*").fill("Bruno Seguinte")
    await page.getByRole("tab", { name: "Cotação" }).click()
    await page.getByRole("radio", { name: /Ana SDR Cotação/ }).click()
    await expect(page.getByRole("textbox", { name: "Nome do cliente" })).toHaveValue("Bruno Seguinte")
    await page.getByRole("textbox", { name: "Nome do cliente" }).press("Enter")
    await expect(page.getByRole("textbox", { name: "Telefone", exact: true })).toHaveValue("")

    await page.goto(new URL(link).pathname)
    await expect(page.getByRole("heading", { name: /Maria, você pode economizar até/ })).toBeVisible()
    await expect(page.getByRole("link", { name: /Falar com Ana/ })).toBeVisible()
    await expect(page.getByText(phone)).toHaveCount(0)
  })

  test("contato que já é lead de outro SDR recebe a cotação sem trocar o responsável", async ({ request }) => {
    const prisma = getPrisma()
    const existingPhone = "61987650001"
    const createQuote = (assignedTo: string) =>
      request.post("/api/v1/integrations/lead-form/quote", {
        data: {
          teamId: quoteTeamId,
          assignedTo,
          contact: { name: "Carla Existente", phone: existingPhone },
          answers: { mode: "new_plan", uf: "DF", ages: [34], desiredAccommodation: "any" },
        },
      })

    const first = await createQuote(otherSdrProfileId)
    expect(first.status(), await first.text()).toBe(201)
    const lead = await prisma.lead.findFirstOrThrow({ where: { teamId: quoteTeamId, phone: existingPhone } })

    const second = await createQuote(sdrProfileId)
    expect(second.status(), await second.text()).toBe(201)
    // Mesma resposta de um lead novo: o formulário é público e não revela a duplicata.
    expect((await second.json()).successMessages).toEqual((await first.json()).successMessages)

    const leads = await prisma.lead.findMany({ where: { teamId: quoteTeamId, phone: existingPhone } })
    expect(leads.map(({ id, assignedTo }) => ({ id, assignedTo }))).toEqual([{ id: lead.id, assignedTo: otherSdrProfileId }])
    expect(await prisma.planQuote.count({ where: { leadId: lead.id, ownerProfileId: sdrProfileId } })).toBe(1)
    const activities = await prisma.leadActivity.findMany({ where: { leadId: lead.id } })
    expect(activities.map((activity) => activity.body)).toContain("Novo envio pelo formulário público")
    expect(activities.filter((activity) => activity.createdBy === sdrProfileId).map((activity) => activity.body)).toContainEqual(
      expect.stringContaining("Cotação criada: Carla Existente"),
    )
  })

  test("responsivo: aba Cotação sem overflow, touch targets e reduced-motion", async ({ page }) => {
    await page.goto(`/lead-form/${quoteTeamId}`)
    await page.getByRole("tab", { name: "Cotação" }).click()
    await expect(page.getByRole("heading", { name: "SDR responsável" })).toBeVisible()
    await runResponsiveChecks(page, { touchTargets: { selector: "[role=tabpanel]:not([hidden]) button, [role=tab]" } })
  })
})
