import { expect, test, type Locator, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { injectE2eAuthCookie } from "../../fixtures/auth";
import { E2E_MASTER_SUPABASE_ID } from "../../support/e2e-ids";
import { disconnectPrisma, findE2eMasterProfile, getPrisma } from "../../support/db";
import { WHATS_NEW_VERSION } from "../../../components/whats-new-modal";
import { hardDeleteLeadsByIds } from "../../support/lead-hard-delete";
import { runResponsiveChecks } from "../../support/responsive";

// Seletores por papel e texto acessivel. Os textos e rotulos usados aqui sao o
// contrato de UI da tela; qualquer ajuste de copy deve refletir aqui.

const DAY_MS = 24 * 60 * 60_000;
const E2E_API_BASE_URL =
  process.env.E2E_BASE_URL || process.env.NEXT_PUBLIC_APP_URL || "http://127.0.0.1:3000";

const createdLeadIds: string[] = [];
const createdProfileIds: string[] = [];

function uniqueToken(): string {
  return randomUUID().replace(/-/g, "").slice(0, 10).toUpperCase();
}

async function findTeamContext() {
  const master = await findE2eMasterProfile();
  if (!master) throw new Error("Seed E2E ausente — rode `bun run db:seed:e2e`");
  if (!master.activeTeamId) throw new Error("Team E2E não encontrado");
  return { master, teamId: master.activeTeamId };
}

async function seedDeletedLead(options: {
  name: string;
  leadCode: string;
  deletedById: string;
  deletedAt?: Date;
  email?: string;
  phone?: string;
}) {
  const prisma = getPrisma();
  const { master, teamId } = await findTeamContext();
  const deletedAt = options.deletedAt ?? new Date();
  const lead = await prisma.lead.create({
    data: {
      id: randomUUID(),
      leadCode: options.leadCode,
      managerId: master.id,
      teamId,
      status: "new_opportunity",
      name: options.name,
      email: options.email ?? null,
      phone: options.phone ?? null,
      createdBy: master.id,
      updatedBy: master.id,
      deletedAt,
      deletedByProfileId: options.deletedById,
      purgeAfter: new Date(deletedAt.getTime() + 30 * DAY_MS),
    },
    select: { id: true, leadCode: true, name: true },
  });
  createdLeadIds.push(lead.id);
  return lead;
}

async function seedTeamProfile(options: { label: string; role: "manager" | "operator"; fullName?: string }) {
  const prisma = getPrisma();
  const { teamId } = await findTeamContext();
  const supabaseId = randomUUID();
  const email = `e2e.excluidos.${options.label}.${supabaseId}@example.com`;
  const profile = await prisma.profile.create({
    data: {
      email,
      supabaseId,
      fullName: options.fullName ?? `E2E ${options.label} ${uniqueToken()}`,
      activeTeamId: teamId,
    },
    select: { id: true, supabaseId: true, email: true, fullName: true },
  });
  createdProfileIds.push(profile.id);
  await prisma.teamMember.create({
    data: {
      teamId,
      profileId: profile.id,
      role: options.role,
      functions: options.role === "operator" ? ["SDR"] : [],
    },
  });
  return { ...profile, teamId };
}

/** Lista de leads excluidos do time, ja com a busca pelo token da rodada. */
async function openDeletedLeads(page: Page, token?: string) {
  await page.goto(`/${E2E_MASTER_SUPABASE_ID}/leads-excluidos`);
  await expect(page.getByRole("heading", { name: "Leads excluídos" })).toBeVisible({ timeout: 30_000 });
  if (token) {
    await page.getByRole("textbox", { name: "Buscar" }).fill(token);
  }
}

/** O funil repõe o filtro da visita anterior ao hidratar: preencher antes disso deixava o nome duplicado no campo. */
async function filterCrmByName(page: Page, name: string) {
  const nameFilter = page.getByPlaceholder("Filtrar por nome...");
  await expect(async () => {
    await nameFilter.fill(name);
    await page.waitForTimeout(500);
    await expect(nameFilter).toHaveValue(name, { timeout: 500 });
  }).toPass({ timeout: 20_000 });
}

/** Todas as ações ficam no menu de três pontos, na linha e no painel. */
async function chooseAction(page: Page, scope: Locator, action: string) {
  await scope.getByRole("button", { name: /Mais ações para/ }).click();
  await page.getByRole("menuitem", { name: action, exact: true }).click();
}

test.describe("app/[supabaseId]/leads-excluidos", () => {
  test.describe.configure({ mode: "serial" });
  test.setTimeout(120_000);

  test.beforeEach(async ({ context }) => {
    const profile = await findE2eMasterProfile();
    expect(profile, "Seed E2E ausente — rode `bun run db:seed:e2e`").not.toBeNull();
    await injectE2eAuthCookie(context);
    await context.addInitScript(
      ({ supabaseId, version }: { supabaseId: string; version: string }) => {
        window.localStorage.setItem(`whats-new:seen:${version}:${supabaseId}`, "true");
      },
      { supabaseId: E2E_MASTER_SUPABASE_ID, version: WHATS_NEW_VERSION },
    );
  });

  test.afterAll(async ({ playwright }) => {
    const prisma = getPrisma();
    const api = await playwright.request.newContext({ baseURL: E2E_API_BASE_URL });
    try {
      // Os leads de teste ficam fora da listagem de cache do CRM depois do cleanup.
      if (createdLeadIds.length > 0) {
        await hardDeleteLeadsByIds(prisma, createdLeadIds);
      }
      if (createdProfileIds.length > 0) {
        await prisma.teamMember.deleteMany({ where: { profileId: { in: createdProfileIds } } });
        await prisma.profile.deleteMany({ where: { id: { in: createdProfileIds } } });
      }
    } finally {
      await api.dispose();
      await disconnectPrisma();
    }
  });

  test("diálogo de exclusão diz que o lead pode ser recuperado por 30 dias e depois é apagado", async ({ page }) => {
    const token = uniqueToken();
    const name = `Dialogo Exclusao E2E ${token}`;
    const { master, teamId } = await findTeamContext();
    const prisma = getPrisma();
    const lead = await prisma.lead.create({
      data: {
        id: randomUUID(),
        leadCode: `E2EDLG${token}`,
        managerId: master.id,
        teamId,
        status: "new_opportunity",
        name,
        phone: "11999990501",
        createdBy: master.id,
        updatedBy: master.id,
      },
      select: { id: true },
    });
    createdLeadIds.push(lead.id);

    // Seed via Prisma nao invalida o cache de listagem do CRM: um PUT idempotente
    // invalida exatamente como uma mutacao real do app (mesmo padrao do crm.spec.ts).
    const headers = { "x-supabase-user-id": E2E_MASTER_SUPABASE_ID, "x-team-id": teamId };
    const invalidate = await page.request.put(`/api/v1/leads/${lead.id}`, { headers, data: { name } });
    expect(invalidate.ok(), "PUT de invalidação do cache falhou").toBe(true);

    await expect(async () => {
      await page.goto(`/${E2E_MASTER_SUPABASE_ID}/crm`);
      await filterCrmByName(page, name);
      await expect(page.getByText(name).first()).toBeVisible({ timeout: 10_000 });
    }).toPass({ timeout: 60_000 });
    await page.getByText(name).first().click();

    const dialog = page.getByRole("dialog");
    await dialog.getByRole("button", { name: "Excluir", exact: true }).click();

    const alert = page.getByRole("alertdialog", { name: "Excluir este lead?" });
    await expect(alert).toBeVisible();
    await expect(alert).toContainText(
      "Por 30 dias, o gestor do time ou o suporte do Corretor Studio pode recuperar este lead.",
    );
    await expect(alert).toContainText("Depois disso, ele é apagado definitivamente.");
    await expect(alert).not.toContainText("Não dá para desfazer");

    // Cancela: o lead continua no funil.
    await alert.getByRole("button", { name: "Cancelar" }).click();
    await expect(alert).toHaveCount(0);
  });

  test("lista mostra Expira em e troca a quantidade por página entre 10, 25, 50 e 100", async ({ page }) => {
    const token = uniqueToken();
    const { master } = await findTeamContext();
    for (let index = 1; index <= 11; index += 1) {
      await seedDeletedLead({
        name: `Lista Excluido E2E ${token} ${String(index).padStart(2, "0")}`,
        leadCode: `E2ELST${token}${String(index).padStart(2, "0")}`,
        deletedById: master.id,
      });
    }

    await openDeletedLeads(page, token);

    await expect(page.getByRole("columnheader", { name: "Expira em" })).toBeVisible();

    await page.getByLabel("Linhas por página").click();
    for (const size of ["10", "25", "50", "100"]) {
      await expect(page.getByRole("option", { name: size, exact: true })).toBeVisible();
    }
    await page.getByRole("option", { name: "10", exact: true }).click();
    await expect(page.getByRole("row", { name: new RegExp(token) })).toHaveCount(10);

    await page.getByLabel("Linhas por página").click();
    await page.getByRole("option", { name: "25", exact: true }).click();
    await expect(page.getByRole("row", { name: new RegExp(token) })).toHaveCount(11);

    await expect(page.getByRole("row", { name: new RegExp(token) }).first()).toContainText(/\d+ dias|Expira hoje/);
    await runResponsiveChecks(page);
  });

  test("filtra por quem excluiu e pela busca", async ({ page }) => {
    const token = uniqueToken();
    const { master } = await findTeamContext();
    const managerName = `E2E gestor ${token}`;
    const manager = await seedTeamProfile({ label: "gestor", role: "manager", fullName: managerName });

    await seedDeletedLead({ name: `Filtro Master ${token} A`, leadCode: `E2EFMA${token}`, deletedById: master.id });
    await seedDeletedLead({ name: `Filtro Master ${token} B`, leadCode: `E2EFMB${token}`, deletedById: master.id });
    await seedDeletedLead({ name: `Filtro Gestor ${token}`, leadCode: `E2EFGE${token}`, deletedById: manager.id });

    await openDeletedLeads(page, token);
    await expect(page.getByRole("row", { name: new RegExp(token) })).toHaveCount(3);

    await page.getByRole("button", { name: "Filtro", exact: true }).click();
    await page.getByRole("option", { name: "Excluído por" }).click();
    await page.getByRole("option", { name: managerName }).click();
    await expect(page.getByRole("row", { name: new RegExp(token) })).toHaveCount(1);
    await expect(page.getByRole("row", { name: new RegExp(`Filtro Gestor ${token}`) })).toBeVisible();

    await expect(page).toHaveURL(new RegExp(`deletedBy=${manager.id}`));

    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Limpar filtros" }).click();
    await page.getByRole("textbox", { name: "Buscar" }).fill(`Filtro Master ${token} B`);
    await expect(page.getByRole("row", { name: new RegExp(`Filtro Master ${token} B`) })).toHaveCount(1);
    await expect(page.getByRole("row", { name: new RegExp(token) })).toHaveCount(1);
  });

  test("restaurar tira o lead da lista e ele volta ao funil", async ({ page }) => {
    const token = uniqueToken();
    const name = `Restaurar E2E ${token}`;
    const { master } = await findTeamContext();
    await seedDeletedLead({ name, leadCode: `E2ERST${token}`, deletedById: master.id });

    // Funil aberto antes da restauração: a listagem fica em cache sem o lead, como numa sessão real.
    await page.goto(`/${E2E_MASTER_SUPABASE_ID}/crm`);
    await filterCrmByName(page, name);
    await expect(page.getByText(name)).toHaveCount(0);
    await page.waitForLoadState("networkidle");

    await openDeletedLeads(page, token);
    const row = page.getByRole("row", { name: new RegExp(name) });
    await expect(row).toHaveCount(1);
    await expect(row.getByRole("button", { name: "Restaurar", exact: true })).toHaveCount(0);
    await chooseAction(page, row, "Restaurar");
    // Com o diálogo aberto a tabela sai da árvore de acessibilidade: "linha sumiu" passava antes de a restauração terminar.
    const restored = page.waitForResponse(
      (response) => response.request().method() === "POST" && /\/deleted\/[^/]+\/restore$/.test(new URL(response.url()).pathname),
    );
    await page.getByRole("alertdialog").getByRole("button", { name: "Restaurar", exact: true }).click();
    expect((await restored).ok()).toBe(true);
    await expect(page.getByRole("alertdialog")).toHaveCount(0);
    await expect(page.getByRole("row", { name: new RegExp(name) })).toHaveCount(0);

    // Uma única abertura do funil: retentar a navegação escondia o defeito da primeira leitura.
    await page.goto(`/${E2E_MASTER_SUPABASE_ID}/crm`);
    await filterCrmByName(page, name);
    await expect(page.getByText(name).first()).toBeVisible({ timeout: 10_000 });
  });

  test("excluir definitivamente só libera após digitar o código do lead", async ({ page }) => {
    const token = uniqueToken();
    const name = `Purgar E2E ${token}`;
    const leadCode = `E2EPRG${token}`;
    const { master } = await findTeamContext();
    const lead = await seedDeletedLead({ name, leadCode, deletedById: master.id });

    await openDeletedLeads(page, token);
    const row = page.getByRole("row", { name: new RegExp(name) });
    await chooseAction(page, row, "Excluir definitivamente");

    const dialog = page.getByRole("alertdialog");
    await expect(dialog).toContainText(/não tem volta/);
    await expect(dialog).toContainText("suporte");

    const confirm = dialog.getByRole("button", { name: "Excluir definitivamente" });
    const codeInput = dialog.getByRole("textbox", { name: /código do lead/i });
    await expect(confirm).toBeDisabled();

    await codeInput.fill("CODIGO-ERRADO");
    await expect(confirm).toBeDisabled();

    await codeInput.fill(leadCode);
    await expect(confirm).toBeEnabled();
    await confirm.click();

    await expect(dialog).toHaveCount(0);
    await expect(page.getByRole("row", { name: new RegExp(name) })).toHaveCount(0);
    expect(await getPrisma().lead.findUnique({ where: { id: lead.id } })).toBeNull();
  });

  test("painel → Restaurar → Esc fecha só o diálogo; o Esc seguinte fecha o painel com foco no lead", async ({ page }) => {
    const token = uniqueToken();
    const name = `Painel Esc E2E ${token}`;
    const { master } = await findTeamContext();
    await seedDeletedLead({ name, leadCode: `E2EPEA${token}`, deletedById: master.id });

    await openDeletedLeads(page, token);
    const leadButton = page.getByRole("row", { name: new RegExp(name) }).getByRole("button", { name, exact: true });
    await leadButton.click();

    const panel = page.getByRole("dialog", { name });
    await expect(panel).toBeVisible();
    await chooseAction(page, panel, "Restaurar");

    const restoreDialog = page.getByRole("alertdialog", { name: `Restaurar ${name}?` });
    await expect(restoreDialog).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);

    await page.keyboard.press("Escape");
    await expect(restoreDialog).toHaveCount(0);
    await expect(panel).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(panel).toHaveCount(0);
    await expect(leadButton).toBeFocused();
    await expect(page.locator("body")).not.toHaveCSS("pointer-events", "none");
    await page.getByRole("textbox", { name: "Buscar" }).click();
    await expect(page.getByRole("textbox", { name: "Buscar" })).toBeFocused();
  });

  test("painel → Restaurar → Cancelar devolve o painel e o foco ao lead; a página aceita clique", async ({ page }) => {
    const token = uniqueToken();
    const name = `Painel Cancelar E2E ${token}`;
    const { master } = await findTeamContext();
    await seedDeletedLead({ name, leadCode: `E2EPCA${token}`, deletedById: master.id });

    await openDeletedLeads(page, token);
    const leadButton = page.getByRole("row", { name: new RegExp(name) }).getByRole("button", { name, exact: true });
    await leadButton.click();

    const panel = page.getByRole("dialog", { name });
    await chooseAction(page, panel, "Restaurar");

    const restoreDialog = page.getByRole("alertdialog", { name: `Restaurar ${name}?` });
    await expect(restoreDialog).toBeVisible();
    await restoreDialog.getByRole("button", { name: "Cancelar", exact: true }).click();
    await expect(restoreDialog).toHaveCount(0);
    await expect(panel).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(panel).toHaveCount(0);
    await expect(leadButton).toBeFocused();
    await expect(page.locator("body")).not.toHaveCSS("pointer-events", "none");
    await page.getByRole("textbox", { name: "Buscar" }).click();
    await expect(page.getByRole("textbox", { name: "Buscar" })).toBeFocused();
    expect(await getPrisma().lead.findFirst({ where: { name, deletedAt: { not: null } } })).not.toBeNull();
  });

  test("painel → Excluir definitivamente → Cancelar devolve o painel e o foco ao lead", async ({ page }) => {
    const token = uniqueToken();
    const name = `Painel Purga E2E ${token}`;
    const { master } = await findTeamContext();
    await seedDeletedLead({ name, leadCode: `E2EPPG${token}`, deletedById: master.id });

    await openDeletedLeads(page, token);
    const leadButton = page.getByRole("row", { name: new RegExp(name) }).getByRole("button", { name, exact: true });
    await leadButton.click();

    const panel = page.getByRole("dialog", { name });
    await chooseAction(page, panel, "Excluir definitivamente");

    const purgeDialog = page.getByRole("alertdialog", { name: `Excluir ${name} definitivamente?` });
    await expect(purgeDialog).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await purgeDialog.getByRole("button", { name: "Cancelar", exact: true }).click();
    await expect(purgeDialog).toHaveCount(0);
    await expect(panel).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(panel).toHaveCount(0);
    await expect(leadButton).toBeFocused();
    await expect(page.locator("body")).not.toHaveCSS("pointer-events", "none");
    await page.getByRole("textbox", { name: "Buscar" }).click();
    await expect(page.getByRole("textbox", { name: "Buscar" })).toBeFocused();
  });

  test("SDR e closer aparecem com foto e o nome surge no foco", async ({ page }) => {
    const token = uniqueToken();
    const name = `Avatar E2E ${token}`;
    const { master } = await findTeamContext();
    const sdr = await seedTeamProfile({ label: "sdr", role: "operator", fullName: `Ana Sdr ${token}` });
    const lead = await seedDeletedLead({ name, leadCode: `E2EAVA${token}`, deletedById: master.id });
    await getPrisma().$executeRaw`UPDATE "corretor_studio_leads" SET "assignedTo" = ${sdr.id}::uuid WHERE id = ${lead.id}::uuid`;

    await openDeletedLeads(page, token);
    const row = page.getByRole("row", { name: new RegExp(name) });
    const avatar = row.getByRole("button", { name: `SDR: Ana Sdr ${token}` });
    await expect(avatar).toHaveText("AS");
    await expect(row.getByText("Closer: sem responsável")).toHaveCount(1);
    await expect(page.getByRole("tooltip")).toHaveCount(0);
    await avatar.hover();
    await expect(page.getByRole("tooltip")).toHaveText(`SDR: Ana Sdr ${token}`);
  });

  test("lead completo abre da tabela e do painel, só para leitura, e o histórico traz o agendamento", async ({ page }) => {
    const token = uniqueToken();
    const name = `Card Completo E2E ${token}`;
    const meetingTitle = `Apresentação ${token}`;
    const prisma = getPrisma();
    const { master, teamId } = await findTeamContext();
    const lead = await prisma.lead.create({
      data: {
        id: randomUUID(),
        leadCode: `E2ECRD${token}`,
        managerId: master.id,
        teamId,
        status: "scheduled",
        name,
        currentTreatment: "Fisioterapia",
        createdBy: master.id,
        updatedBy: master.id,
      },
      select: { id: true },
    });
    createdLeadIds.push(lead.id);
    await prisma.leadsSchedule.create({
      data: { leadId: lead.id, date: new Date("2026-12-18T17:00:00.000Z"), meetingTitle, meetingLink: "https://meet.example.test/abc" },
    });
    await prisma.leadActivity.create({ data: { leadId: lead.id, type: "call", body: `Ligação ${token}`, createdBy: master.id, outcome: "answered" } });
    const deletedAt = new Date();
    await prisma.lead.update({
      where: { id: lead.id },
      data: { deletedAt, deletedByProfileId: master.id, purgeAfter: new Date(deletedAt.getTime() + 30 * DAY_MS) },
    });

    await openDeletedLeads(page, token);
    const row = page.getByRole("row", { name: new RegExp(name) });
    await chooseAction(page, row, "Ver lead completo");

    const card = page.getByRole("dialog", { name });
    await expect(card).toContainText("Lead excluído, somente leitura.");
    await expect(card.getByText("Fisioterapia")).toBeVisible({ timeout: 30_000 });
    await expect(card.getByText(meetingTitle)).toBeVisible();
    await expect(card.getByText("18/12/2026 14:00")).toBeVisible();
    await expect(card.getByRole("textbox")).toHaveCount(0);
    await expect(card.getByRole("button", { name: /Salvar|Excluir|Mesclar|Transferir/ })).toHaveCount(0);
    await card.getByRole("tab", { name: "Contatos" }).click();
    await expect(card.getByRole("list", { name: "Contatos com o lead" })).toContainText("Atendeu");

    await page.keyboard.press("Escape");
    await expect(card).toHaveCount(0);
    const leadButton = row.getByRole("button", { name, exact: true });
    await expect(leadButton).toBeFocused();

    await leadButton.click();
    const panel = page.getByRole("dialog", { name });
    await expect(panel.getByText("Agendamento criado")).toBeVisible({ timeout: 30_000 });
    await expect(panel.getByText("Data e hora: 18/12/2026 14:00")).toBeVisible();
    await expect(panel.getByText(`Título: ${meetingTitle}`)).toBeVisible();
    await expect(panel.getByText(`Ligação ${token}`)).toBeVisible();

    await chooseAction(page, panel, "Ver lead completo");
    await expect(page.getByRole("tab", { name: "Dados" })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole("dialog")).toHaveCount(1);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("tab", { name: "Dados" })).toHaveCount(0);
    await expect(panel.getByRole("heading", { name: "Histórico" })).toBeVisible();

    // Por último: a checagem responsiva recarrega a página.
    await chooseAction(page, panel, "Ver lead completo");
    await expect(page.getByText("Fisioterapia")).toBeVisible({ timeout: 30_000 });
    await runResponsiveChecks(page);
  });

  test("Esc no menu do painel fecha só o menu", async ({ page }) => {
    const token = uniqueToken();
    const name = `Menu Esc E2E ${token}`;
    const { master } = await findTeamContext();
    await seedDeletedLead({ name, leadCode: `E2EMES${token}`, deletedById: master.id });

    await openDeletedLeads(page, token);
    await page.getByRole("row", { name: new RegExp(name) }).getByRole("button", { name, exact: true }).click();
    const panel = page.getByRole("dialog", { name });
    await panel.getByRole("button", { name: /Mais ações para/ }).click();
    await expect(page.getByRole("menuitem", { name: "Restaurar", exact: true })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("menu")).toHaveCount(0);
    await expect(panel).toBeVisible();
  });

  test("operador não acessa a tela nem a API de leads excluídos", async ({ context, page }) => {
    const operator = await seedTeamProfile({ label: "operador", role: "operator" });
    await injectE2eAuthCookie(context, { supabaseId: operator.supabaseId, email: operator.email });

    await page.goto(`/${operator.supabaseId}/leads-excluidos`);
    await expect(page.getByRole("heading", { name: "Leads excluídos" })).toHaveCount(0);

    const response = await page.request.get("/api/v1/leads/deleted", {
      headers: {
        "x-supabase-user-id": operator.supabaseId,
        "x-team-id": operator.teamId,
      },
    });
    expect(response.status()).toBe(403);
  });
});
