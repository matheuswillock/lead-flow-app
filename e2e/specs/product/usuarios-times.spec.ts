import { expect, test, type Page, type Request, type Route } from "@playwright/test";
import { WHATS_NEW_VERSION } from "../../../components/whats-new-modal";
import type { DirectoryAccessSummary, DirectoryUser, TeamDirectory } from "../../../lib/teams/team-directory";
import { injectE2eAuthCookie } from "../../fixtures/auth";
import { disconnectPrisma, findE2eMasterProfile } from "../../support/db";
import { E2E_MASTER_SUPABASE_ID } from "../../support/e2e-ids";
import { runResponsiveChecks } from "../../support/responsive";

// O cliente fala com `/api/q/...` (proxy de consulta) e a API é `/api/v1/...`: cobre os dois.
const TEAM_API = "**/api/*/teams";
const DIRECTORY_API = `**/api/*/manager/${E2E_MASTER_SUPABASE_ID}/team-directory`;
const SALES = "11111111-1111-4111-8111-111111111111";
const RENEWALS = "22222222-2222-4222-8222-222222222222";
const HOUR_MS = 3_600_000;

type RecordedCall = { method: string; path: string; body: unknown };

function user(id: string, name: string, overrides: Partial<DirectoryUser> = {}): DirectoryUser {
  return {
    id,
    name,
    email: `${id}@horizonte.example`,
    phone: "11988880001",
    avatarUrl: null,
    isMaster: false,
    isSelf: false,
    isLocked: false,
    canEditPerson: true,
    memberships: [{ teamId: SALES, role: "operator", functions: ["SDR"], permissions: [] }],
    hiddenTeamsCount: 0,
    ...overrides,
  };
}

function buildDirectory(): TeamDirectory {
  const createdAt = new Date(Date.now() - 2 * HOUR_MS).toISOString();
  const team = { memberCount: 2, sdrCount: 1, closerCount: 0, canManageUsers: true, canEdit: true };
  return {
    accountName: "Corretora Horizonte",
    viewer: { profileId: "master", isMaster: true, canManageUsers: true, canManageTeams: true },
    seats: { used: 3, total: 5, free: 2, hasFreeTeam: false, userMonthlyPrice: 19.9, teamMonthlyPrice: 29.9 },
    teams: [
      { ...team, id: SALES, name: "Comercial SP", color: "blue", icon: "target" },
      { ...team, id: RENEWALS, name: "Renovações", color: "violet", icon: "calendar" },
    ],
    users: [
      user("master", "Helena Duarte", { isMaster: true, isSelf: true, isLocked: true, memberships: [] }),
      user("larissa", "Larissa Prado"),
      user("tiago", "Tiago Lemos", {
        memberships: [{ teamId: RENEWALS, role: "backoffice", functions: [], permissions: [] }],
      }),
    ],
    requests: [
      { id: "r-aline", teamId: SALES, name: "Aline Barros", email: "aline@horizonte.example", phone: "11977770001", createdAt, conflict: null },
      { id: "r-tiago", teamId: SALES, name: "Tiago Lemos", email: "tiago@horizonte.example", phone: "11977770002", createdAt, conflict: "member" },
    ],
    links: [],
    payments: [
      { id: "p-1", kind: "user", name: "Rodrigo Leal", hasFailed: false, createdAt, monthlyPrice: 19.9, checkoutPath: "/pagar", canCancel: true },
    ],
  };
}

const ACCESS: DirectoryAccessSummary[] = [
  { profileId: "master", lastSignInAt: new Date().toISOString(), lastEmail: null },
  { profileId: "larissa", lastSignInAt: new Date().toISOString(), lastEmail: null },
  { profileId: "tiago", lastSignInAt: null, lastEmail: { status: "bounced", createdAt: new Date().toISOString() } },
];

function fulfill(route: Route, result: unknown, status = 200, message = "") {
  const isValid = status < 400;
  return route.fulfill({
    status,
    contentType: "application/json",
    body: JSON.stringify({
      isValid,
      successMessages: isValid && message ? [message] : [],
      errorMessages: isValid ? [] : [message],
      result,
    }),
  });
}

/** Nada é gravado: a API é simulada e as ações ficam registradas para conferência. */
async function mockDirectory(page: Page, directory = buildDirectory()): Promise<RecordedCall[]> {
  const calls: RecordedCall[] = [];
  const record = (request: Request) => {
    const path = new URL(request.url()).pathname.split("/team-directory")[1];
    calls.push({ method: request.method(), path, body: request.postDataJSON() });
    return path;
  };
  await page.route(DIRECTORY_API, (route) => fulfill(route, directory));
  await page.route(`${DIRECTORY_API}/**`, (route) => {
    const request = route.request();
    if (request.url().endsWith("/access-summary")) return fulfill(route, ACCESS);
    const path = record(request);
    if (path === "/registration-links") {
      return fulfill(route, {
        id: "l-1",
        teamId: SALES,
        path: "/cadastro/token-simulado",
        receivedCount: 0,
        expiresAt: new Date(Date.now() + 7 * 24 * HOUR_MS).toISOString(),
      });
    }
    return fulfill(route, { status: "created", checkoutPath: null });
  });
  return calls;
}

/** APIs do próprio time, usadas pelas abas de "Editar time". */
async function mockTeamSettings(page: Page): Promise<RecordedCall[]> {
  const calls: RecordedCall[] = [];
  const answers: Record<string, unknown> = {
    "/members": {
      team: { id: SALES, name: "Comercial SP" },
      members: [
        { id: "m1", profileId: "larissa", name: "Larissa Prado", email: "larissa@horizonte.example", role: "operator", functions: ["SDR"], isMaster: false, isCorretorStudioStaff: false },
      ],
      eligibleProfiles: [{ id: "bruno", name: "Bruno Vidal", email: "bruno@horizonte.example" }],
      transferCandidates: [{ id: "larissa", name: "Larissa Prado", email: "larissa@horizonte.example" }],
      transferTargets: [],
      canManageTransferRoutes: true,
      canManageMembers: true,
    },
    "/status-rules": { disabledStatuses: ["no_show"], leadTimeRules: [], combinedRules: [] },
    "/lead-custom-fields": [],
    "/schedule-settings": { durationMinutes: 45 },
  };
  await page.route(`${TEAM_API}/${SALES}{,/**}`, (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.split(`/teams/${SALES}`)[1];
    if (request.method() === "GET") return fulfill(route, answers[path] ?? null);
    calls.push({ method: request.method(), path, body: request.postDataJSON() });
    return fulfill(route, null);
  });
  return calls;
}

async function openDirectory(page: Page, query = "") {
  await page.goto(`/${E2E_MASTER_SUPABASE_ID}/manager-users${query}`);
  await expect(page.getByRole("heading", { level: 1, name: "Usuários e times" })).toBeVisible({ timeout: 60_000 });
}

test.describe("Usuários e times", () => {
  test.describe.configure({ timeout: 120_000 });

  test.beforeEach(async ({ context }) => {
    await injectE2eAuthCookie(context);
    expect(await findE2eMasterProfile()).not.toBeNull();
    await context.addInitScript(
      ({ supabaseId, version }: { supabaseId: string; version: string }) => {
        window.localStorage.setItem(`whats-new:seen:${version}:${supabaseId}`, "true");
      },
      { supabaseId: E2E_MASTER_SUPABASE_ID, version: WHATS_NEW_VERSION },
    );
  });

  test.afterAll(async () => {
    await disconnectPrisma();
  });

  test("lista a equipe, busca, filtra e não deixa editar o master", async ({ page }) => {
    await mockDirectory(page);
    await openDirectory(page);
    const table = page.getByRole("table");
    await expect(table.getByRole("row", { name: /Larissa Prado/ })).toContainText("Ativo");
    await expect(table.getByRole("row", { name: /Tiago Lemos/ })).toContainText("E-mail não entregue");
    await expect(page.getByRole("button", { name: "Editar Helena Duarte" })).toHaveCount(0);

    // Os filtros ficam ao lado da busca, não no cabeçalho da tabela.
    await expect(table.getByRole("columnheader").getByRole("button")).toHaveCount(0);

    await page.getByRole("textbox", { name: "Buscar usuário" }).fill("ninguém com esse nome");
    await expect(page.getByText("Nenhum usuário encontrado")).toBeVisible();
    await page.getByRole("button", { name: "Limpar busca e filtros" }).click();
    await expect(table.getByRole("row", { name: /Larissa Prado/ })).toBeVisible();
  });

  test("pagina a lista e deixa escolher quantas pessoas por página", async ({ page }) => {
    const directory = buildDirectory();
    directory.users = Array.from({ length: 23 }, (_, index) => user(`p${index + 1}`, `Pessoa ${String(index + 1).padStart(2, "0")}`));
    await mockDirectory(page, directory);
    await openDirectory(page);
    const rows = page.getByRole("table").getByRole("row", { name: /Pessoa/ });
    await expect(rows).toHaveCount(10);
    await expect(page.getByText("1 a 10 de 23")).toBeVisible();
    await page.getByRole("button", { name: "Próxima página" }).click();
    await page.getByRole("button", { name: "Próxima página" }).click();
    await expect(rows).toHaveCount(3);

    await page.getByRole("navigation", { name: "Paginação de usuários" }).getByRole("combobox").click();
    await page.getByRole("option", { name: "25" }).click();
    await expect(rows).toHaveCount(23);
  });

  test("sem vaga ou time livre, criar leva o master ao pagamento", async ({ page }) => {
    const directory = buildDirectory();
    directory.seats = { ...directory.seats, used: 5, free: 0 };
    await mockDirectory(page, directory);
    const checkout = `/addon-checkout/99999999-9999-4999-8999-999999999999`;
    await page.route(`${DIRECTORY_API}/users`, (route) => fulfill(route, { status: "pending_payment", checkoutPath: checkout }));
    await openDirectory(page);
    await page.getByRole("button", { name: "Adicionar usuário" }).click();
    await page.getByRole("menuitem", { name: /Preencher manualmente/ }).click();
    const person = page.getByRole("dialog", { name: "Preencher manualmente" });
    await person.getByLabel("Nome completo").fill("Maria Nova");
    await person.getByLabel("E-mail").fill("maria@horizonte.example");
    await person.getByLabel("Telefone").fill("11999998888");
    await person.getByRole("combobox").click();
    await page.getByRole("option", { name: "Renovações" }).click();
    await person.getByRole("button", { name: "Ir para o pagamento" }).click();
    await expect(page).toHaveURL(new RegExp(`${checkout}$`), { timeout: 60_000 });

    await page.route("**/api/*/teams/payments/create", (route) =>
      fulfill(route, { pendingActionId: "99999999-9999-4999-8999-999999999999" }));
    await openDirectory(page, "?aba=times");
    await page.getByRole("button", { name: "Criar time" }).click();
    const team = page.getByRole("dialog", { name: "Criar time" });
    await team.getByLabel("Nome do time").fill("Comercial Sul");
    await team.getByRole("button", { name: "Ir para o pagamento" }).click();
    await expect(page).toHaveURL(new RegExp(`${checkout}$`), { timeout: 60_000 });
  });

  test("sem pendências mostra um único aviso com o cadastro de usuário", async ({ page }) => {
    await mockDirectory(page, { ...buildDirectory(), requests: [], payments: [] });
    await openDirectory(page);
    await page.getByRole("tab", { name: /Pendências/ }).click();
    const panel = page.getByRole("tabpanel", { name: /Pendências/ });
    await expect(panel.getByText("Nenhuma pendência")).toBeVisible();
    await panel.getByRole("button", { name: "Adicionar usuário" }).click();
    await expect(page.getByRole("dialog", { name: "Preencher manualmente" })).toBeVisible();
  });

  test("cadastro manual exige os três dados e o time, e mostra e-mail repetido no campo", async ({ page }) => {
    const calls = await mockDirectory(page);
    await openDirectory(page);
    await page.getByRole("button", { name: "Adicionar usuário" }).click();
    await page.getByRole("menuitem", { name: /Preencher manualmente/ }).click();
    const dialog = page.getByRole("dialog", { name: "Preencher manualmente" });
    const save = dialog.getByRole("button", { name: "Criar usuário" });

    await dialog.getByLabel("Nome completo").fill("Maria Nova");
    await dialog.getByLabel("E-mail").fill("maria@horizonte.example");
    await save.click();
    await expect(dialog.getByText("Informe o telefone com DDD.")).toBeVisible();
    await expect(dialog.getByText("Selecione o time.")).toBeVisible();
    expect(calls).toHaveLength(0);

    const phone = dialog.getByLabel("Telefone");
    await phone.fill("11999998888");
    await expect(phone).toHaveValue("(11) 99999-8888");
    // O telefone é de outra pessoa: o navegador não pode sugerir o de quem está logado.
    await expect(phone).toHaveAttribute("autocomplete", "off");
    await dialog.getByRole("combobox").click();
    await page.getByRole("option", { name: "Renovações" }).click();

    await page.route(`${DIRECTORY_API}/users`, (route) => fulfill(route, null, 409, "Este e-mail já está em uso."), { times: 1 });
    await save.click();
    await expect(dialog.getByText("Este e-mail já está em uso.")).toBeVisible();
    await expect(dialog.getByLabel("E-mail")).toBeFocused();

    await save.click();
    await expect(dialog).toBeHidden();
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({
      method: "POST",
      path: "/users",
      body: {
        person: { name: "Maria Nova", email: "maria@horizonte.example" },
        access: { teamId: RENEWALS, role: "operator" },
      },
    });
  });

  test("editar passa pela revisão e só então salva", async ({ page }) => {
    const calls = await mockDirectory(page);
    await openDirectory(page);
    await page.getByRole("button", { name: "Editar Larissa Prado" }).click();
    const form = page.getByRole("dialog", { name: "Editar usuário" });
    await form.getByRole("button", { name: /Comercial SP/ }).first().click();
    await form.getByRole("radio", { name: "Manager" }).click();
    await form.getByRole("button", { name: "Revisar e salvar" }).click();

    const review = page.getByRole("dialog", { name: "Confirmar alterações" });
    await expect(review.getByText(/Comercial SP: nível Operator → Manager/)).toBeVisible();
    expect(calls).toHaveLength(0);
    await review.getByRole("button", { name: "Salvar alterações" }).click();
    await expect(review).toBeHidden();
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({
      method: "PUT",
      path: "/users/larissa",
      body: { memberships: [{ teamId: SALES, role: "manager" }] },
    });
    // Só o acesso mudou: os dados da pessoa não são reenviados.
    expect(calls[0].body).not.toHaveProperty("person");
  });

  test("gera o link do time e entrega pronto para o WhatsApp", async ({ page }) => {
    const calls = await mockDirectory(page);
    await openDirectory(page);
    await page.getByRole("button", { name: "Adicionar usuário" }).click();
    await page.getByRole("menuitem", { name: /Enviar link de cadastro/ }).click();
    await page.getByRole("button", { name: "Gerar link" }).click();
    await expect(page.getByLabel("Link do time Comercial SP")).toHaveValue(/^https?:\/\/.+\/cadastro\/token-simulado$/);
    await expect(page.getByRole("link", { name: "Enviar pelo WhatsApp" })).toHaveAttribute(
      "href",
      /^https:\/\/wa\.me\/\?text=.*cadastro%2Ftoken-simulado$/,
    );
    expect(calls).toEqual([{ method: "POST", path: "/registration-links", body: { teamId: SALES } }]);
  });

  test("pendências: aprova definindo o acesso, descarta repetido e cancela pagamento", async ({ page }) => {
    const calls = await mockDirectory(page);
    await openDirectory(page);
    await page.getByRole("button", { name: /Para aprovar/ }).click();
    // Quem já está na equipe não pode ser aprovado de novo.
    await expect(page.getByText("Já está na equipe")).toBeVisible();
    await expect(page.getByRole("button", { name: "Conferir o cadastro de Tiago Lemos" })).toHaveCount(0);

    await page.getByRole("button", { name: "Conferir o cadastro de Aline Barros" }).click();
    const dialog = page.getByRole("dialog", { name: "Aprovar cadastro" });
    await expect(dialog.getByText("(11) 97777-0001")).toBeVisible();
    await dialog.getByRole("switch", { name: /Closer/ }).click();
    await dialog.getByRole("button", { name: "Aprovar" }).click();
    await expect(dialog).toBeHidden();

    await page.getByRole("button", { name: "Descartar o cadastro de Tiago Lemos" }).click();
    await expect.poll(() => calls.length).toBe(2);
    await page.getByRole("button", { name: "Cancelar Rodrigo Leal" }).click();
    await page.getByRole("button", { name: "Cancelar pendência" }).click();
    await expect.poll(() => calls.length).toBe(3);

    expect(calls[0]).toMatchObject({
      path: "/registration-requests/r-aline/approve",
      body: { access: { teamId: SALES, role: "operator", functions: ["CLOSER"], permissions: [] } },
    });
    expect(calls[1]).toMatchObject({ method: "POST", path: "/registration-requests/r-tiago/reject" });
    expect(calls[2]).toMatchObject({ method: "DELETE", path: "/payments/p-1" });
  });

  test("editar time troca cor, ícone e membros", async ({ page }) => {
    const calls = await mockDirectory(page);
    await mockTeamSettings(page);
    await openDirectory(page, "?aba=times");
    await page.getByRole("button", { name: "Editar o time Comercial SP" }).click();
    const dialog = page.getByRole("dialog", { name: "Comercial SP" });
    await dialog.getByRole("radio", { name: "Verde" }).click();
    await dialog.getByRole("radio", { name: "Troféu" }).click();
    await dialog.getByRole("tab", { name: "Membros" }).click();
    await dialog.getByRole("checkbox", { name: "Tiago Lemos" }).click();
    await dialog.getByRole("button", { name: "Salvar alterações" }).click();
    await expect(dialog).toBeHidden();
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({
      method: "PUT",
      path: `/teams/${SALES}`,
      body: {
        name: "Comercial SP",
        color: "green",
        icon: "trophy",
        members: [
          { profileId: "larissa", role: "operator" },
          { profileId: "tiago", role: "operator" },
        ],
      },
    });
  });

  test("endereço antigo /teams abre a aba Times, e as configurações do time ficam em Editar time", async ({ page }) => {
    await mockDirectory(page);
    const calls = await mockTeamSettings(page);
    await page.goto(`/${E2E_MASTER_SUPABASE_ID}/teams`);
    await expect(page).toHaveURL(/\/manager-users\?aba=times$/, { timeout: 60_000 });
    await page.getByRole("button", { name: "Editar o time Comercial SP" }).click();
    const dialog = page.getByRole("dialog", { name: "Comercial SP" });

    await dialog.getByRole("tab", { name: "Membros" }).click();
    await dialog.getByRole("button", { name: "Trazer Bruno Vidal de volta" }).click();
    await expect.poll(() => calls).toEqual([{ method: "POST", path: "/members", body: { profileId: "bruno" } }]);
    await expect(dialog.getByText("Convidar pessoa de outra conta")).toBeVisible();

    await dialog.getByRole("tab", { name: "Regras" }).click();
    const save = dialog.getByRole("button", { name: "Salvar regras" });
    await expect(save).toBeDisabled();
    await dialog.getByRole("checkbox", { name: "Perdido" }).first().click();
    await save.click();
    await expect.poll(() => calls.at(-1)).toMatchObject({
      method: "PUT",
      path: "/status-rules",
      body: { disabledStatuses: ["no_show", "opportunityLost"] },
    });

    await dialog.getByRole("tab", { name: "Campos" }).click();
    await dialog.getByRole("button", { name: "Criar campo" }).click();
    const field = page.getByRole("dialog", { name: "Novo campo" });
    await field.getByLabel("Nome do campo").fill("Operadora atual");
    await field.getByRole("button", { name: "Salvar campo" }).click();
    await expect.poll(() => calls.at(-1)).toMatchObject({
      method: "POST",
      path: "/lead-custom-fields",
      body: { key: "operadora_atual", label: "Operadora atual", type: "text" },
    });

    await dialog.getByRole("tab", { name: "Agendamento" }).click();
    await expect(dialog.getByLabel("Duração dos slots de reunião")).toHaveText(/45 minutos/);

    await dialog.getByRole("tab", { name: "Avançado" }).click();
    await dialog.getByRole("button", { name: "Excluir time" }).click();
    const confirm = page.getByRole("dialog", { name: "Excluir Comercial SP?" });
    await expect(confirm.getByRole("button", { name: "Excluir time" })).toBeDisabled();
    await confirm.getByRole("checkbox", { name: /Exportar as informações/ }).click();
    await confirm.getByLabel("Digite sua senha").fill("senha-de-teste");
    await confirm.getByRole("button", { name: "Exportar e excluir" }).click();
    await expect.poll(() => calls.at(-1)).toEqual({
      method: "DELETE",
      path: "",
      body: { password: "senha-de-teste", exportData: true },
    });
  });

  test("reordena campos com posição repetida e se recupera de uma gravação que falhou", async ({ page }) => {
    await mockDirectory(page);
    await mockTeamSettings(page);
    const base = { teamId: SALES, type: "text", options: null, isRequired: false, showOnPublicForm: false, isActive: true };
    const fields = ["Alfa", "Beta", "Gama"].map((label) => ({ ...base, id: label, key: label, label, displayOrder: 0 }));
    let writes = 0;
    await page.route(`${TEAM_API}/${SALES}/lead-custom-fields{,/**,?*}`, (route) => {
      const request = route.request();
      if (request.method() === "GET") return fulfill(route, fields);
      writes += 1;
      if (writes === 2) return fulfill(route, null, 500, "Falha simulada.");
      const field = fields.find(({ id }) => request.url().endsWith(`/${id}`));
      Object.assign(field ?? {}, request.postDataJSON());
      return fulfill(route, field);
    });
    await openDirectory(page, "?aba=times");
    await page.getByRole("button", { name: "Editar o time Comercial SP" }).click();
    const dialog = page.getByRole("dialog", { name: "Comercial SP" });
    await dialog.getByRole("tab", { name: "Campos" }).click();
    const order = () =>
      dialog.getByRole("button", { name: /^Editar (Alfa|Beta|Gama)$/ }).evaluateAll((items) => items.map((item) => item.getAttribute("aria-label")));

    await dialog.getByRole("button", { name: "Descer Alfa" }).click();
    await expect(page.getByText("Falha simulada.")).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Subir Gama" })).toBeEnabled();

    await dialog.getByRole("button", { name: "Subir Gama" }).click();
    await expect.poll(async () => (await order()).indexOf("Editar Gama")).toBe(1);
    await expect.poll(() => new Set(fields.map((field) => field.displayOrder)).size).toBe(3);
  });

  test("falha ao carregar explica e permite tentar de novo", async ({ page }) => {
    await mockDirectory(page);
    await page.route(DIRECTORY_API, (route) => fulfill(route, null, 500, "Não foi possível carregar a equipe."));
    await page.goto(`/${E2E_MASTER_SUPABASE_ID}/manager-users`);
    await expect(page.getByText("Não foi possível abrir Usuários e times")).toBeVisible({ timeout: 60_000 });
    await page.unroute(DIRECTORY_API);
    await page.route(DIRECTORY_API, (route) => fulfill(route, buildDirectory()));
    await page.getByRole("button", { name: "Tentar de novo" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Usuários e times" })).toBeVisible();
  });

  test("quem não administra ninguém ainda pode trocar o time em uso", async ({ page }) => {
    await page.route(DIRECTORY_API, (route) => fulfill(route, null, 403, "Você não tem permissão."));
    await page.route(`${DIRECTORY_API}/access-summary`, (route) => fulfill(route, null, 403, "Você não tem permissão."));
    await openDirectory(page);
    await expect(page.getByText("Escolha o time em que você quer trabalhar.")).toBeVisible();
    await expect(page.getByText("Em uso")).toBeVisible();
    await expect(page.getByRole("tab")).toHaveCount(0);
  });

  test("responsivo: lista, pendências e formulário no celular", async ({ page }) => {
    await mockDirectory(page);
    await openDirectory(page);
    const checks = { touchTargets: { selector: '[data-page="usuarios-e-times"] :is(a[href], button)' } };
    await runResponsiveChecks(page, checks);
    await page.getByRole("tab", { name: /Pendências/ }).click();
    await runResponsiveChecks(page, checks);

    await page.setViewportSize({ width: 375, height: 812 });
    await page.getByRole("tab", { name: /Usuários/ }).click();
    await page.getByRole("button", { name: /Larissa Prado/ }).click();
    const dialog = page.getByRole("dialog", { name: "Editar usuário" });
    await expect(dialog.getByRole("button", { name: "Revisar e salvar" })).toBeInViewport();
    const phone = dialog.getByLabel("Telefone");
    // offsetHeight é a altura de layout: não sofre a escala da animação de abertura do diálogo
    // (boundingBox mediu 42–43px na CI enquanto o campo tinha min-h-11 = 44px).
    expect(await phone.evaluate((el) => (el as HTMLElement).offsetHeight)).toBeGreaterThanOrEqual(44);
    // Abaixo de 16px o Safari do iPhone dá zoom ao focar o campo e quebra o layout do diálogo.
    expect(await phone.evaluate((el) => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(16);
  });
});
