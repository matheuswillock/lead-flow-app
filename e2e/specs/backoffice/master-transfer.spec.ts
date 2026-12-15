import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { injectE2eAuthCookie } from "../../fixtures/auth";
import { disconnectPrisma, getPrisma } from "../../support/db";
import { signE2eJwt } from "../../../lib/e2e/e2e-jwt";
import { runResponsiveChecks } from "../../support/responsive";

type CreatedRecords = {
  backofficeProfileId: string | null;
  masterProfileId: string | null;
  candidateProfileId: string | null;
  noLoginProfileId: string | null;
  teamId: string | null;
};

function uniqueEmail(prefix: string): string {
  return `${prefix}.${Date.now()}.${Math.random().toString(36).slice(2, 8)}@example.com`;
}

test.describe("backoffice clients master transfer", () => {
  test.describe.configure({ mode: "serial" });
  test.setTimeout(120_000);

  const created: CreatedRecords = {
    backofficeProfileId: null,
    masterProfileId: null,
    candidateProfileId: null,
    noLoginProfileId: null,
    teamId: null,
  };
  let backofficeSupabaseId = "";
  let backofficeEmail = "";
  let masterName = "";
  let teamName = "";
  let candidateName = "";
  let candidateEmail = "";
  let noLoginEmail = "";

  test.beforeAll(async () => {
    const prisma = getPrisma();
    const suffix = randomUUID().slice(0, 8);

    backofficeSupabaseId = randomUUID();
    backofficeEmail = uniqueEmail("e2e.backoffice.master-transfer");
    const backofficeProfile = await prisma.profile.create({
      data: {
        supabaseId: backofficeSupabaseId,
        email: backofficeEmail,
        fullName: "E2E Backoffice Master Transfer",
        role: "backoffice",
        isMaster: false,
      },
      select: { id: true, email: true },
    });
    created.backofficeProfileId = backofficeProfile.id;
    await prisma.backofficeUser.create({
      data: { profileId: backofficeProfile.id, email: backofficeProfile.email, fullAccess: true, isActive: true },
    });

    masterName = `E2E Cliente Troca Master ${suffix}`;
    const master = await prisma.profile.create({
      data: {
        supabaseId: randomUUID(),
        email: uniqueEmail("e2e.master.transfer"),
        fullName: masterName,
        role: "manager",
        isMaster: true,
        subscriptionStatus: "past_due",
        subscriptionCycle: "monthly",
      },
      select: { id: true },
    });
    created.masterProfileId = master.id;
    await prisma.profileSubscription.create({
      data: { profileId: master.id, subscriptionStatus: "past_due", subscriptionCycle: "monthly" },
    });

    teamName = `E2E Time Troca Master ${suffix}`;
    const team = await prisma.team.create({
      data: { name: teamName, masterId: master.id, isDefault: true },
      select: { id: true },
    });
    created.teamId = team.id;
    await prisma.teamMember.create({
      data: { teamId: team.id, profileId: master.id, role: "manager", functions: ["CLOSER"] },
    });

    candidateName = `E2E Novo Master ${suffix}`;
    candidateEmail = uniqueEmail("e2e.candidate.transfer");
    const candidate = await prisma.profile.create({
      data: {
        supabaseId: randomUUID(),
        email: candidateEmail,
        fullName: candidateName,
        role: "operator",
        isMaster: false,
        managerId: master.id,
      },
      select: { id: true },
    });
    created.candidateProfileId = candidate.id;
    // Linha vazia de assinatura, como a de membros comuns em produção: deve ser descartada na troca.
    await prisma.profileSubscription.create({ data: { profileId: candidate.id } });
    await prisma.teamMember.create({
      data: { teamId: team.id, profileId: candidate.id, role: "operator", functions: ["SDR"] },
    });

    noLoginEmail = uniqueEmail("e2e.nologin.transfer");
    const noLogin = await prisma.profile.create({
      data: { email: noLoginEmail, fullName: `E2E Sem Login ${suffix}`, role: "operator", isMaster: false },
      select: { id: true },
    });
    created.noLoginProfileId = noLogin.id;
    await prisma.teamMember.create({
      data: { teamId: team.id, profileId: noLogin.id, role: "operator", functions: ["SDR"] },
    });
  });

  test.afterAll(async () => {
    const prisma = getPrisma();
    const profileIds = [created.masterProfileId, created.candidateProfileId, created.noLoginProfileId].filter(
      (id): id is string => Boolean(id),
    );
    if (created.teamId) {
      await prisma.teamMember.deleteMany({ where: { teamId: created.teamId } }).catch(() => null);
      await prisma.team.deleteMany({ where: { id: created.teamId } }).catch(() => null);
    }
    await prisma.profileSubscription.deleteMany({ where: { profileId: { in: profileIds } } }).catch(() => null);
    await prisma.profile.updateMany({ where: { id: { in: profileIds } }, data: { managerId: null } }).catch(() => null);
    await prisma.profile.deleteMany({ where: { id: { in: profileIds } } }).catch(() => null);
    if (created.backofficeProfileId) {
      await prisma.backofficeUser.deleteMany({ where: { profileId: created.backofficeProfileId } }).catch(() => null);
      await prisma.profile.deleteMany({ where: { id: created.backofficeProfileId } }).catch(() => null);
    }
    await disconnectPrisma();
  });

  test.beforeEach(async ({ context, baseURL }) => {
    const token = signE2eJwt({ supabaseId: backofficeSupabaseId, email: backofficeEmail });
    await injectE2eAuthCookie(context, { token, baseUrl: baseURL ?? "http://127.0.0.1:3000" });
  });

  async function openTransferDialog(page: import("@playwright/test").Page, memberEmail: string) {
    await page.goto(`/backoffice/clients/${created.masterProfileId}`);
    await expect(page.getByRole("heading", { name: masterName })).toBeVisible({ timeout: 60_000 });
    await page.getByText(teamName).click();
    const memberRow = page.locator("tr", { hasText: memberEmail });
    await expect(memberRow).toBeVisible({ timeout: 30_000 });
    await memberRow.getByRole("button").click();
    await page.getByRole("menuitem", { name: "Tornar master da conta" }).click();
    return page.getByRole("dialog", { name: "Tornar master da conta" });
  }

  test("rota exige sessão de backoffice", async ({ playwright, baseURL }) => {
    const anonymous = await playwright.request.newContext({ baseURL: baseURL ?? "http://127.0.0.1:3000" });
    const response = await anonymous.post(`/api/v1/backoffice/platform-users/${created.masterProfileId}/master-transfer`, {
      data: { newMasterId: created.candidateProfileId, confirmEmail: candidateEmail },
    });
    expect(response.status()).toBe(401);
    await anonymous.dispose();
  });

  test("bloqueia membro sem login criado", async ({ page }) => {
    const dialog = await openTransferDialog(page, noLoginEmail);
    await expect(dialog.getByText("Não é possível trocar o master")).toBeVisible({ timeout: 30_000 });
    await expect(dialog.getByText(/não tem login criado/)).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Tornar master" })).toHaveCount(0);
    await dialog.getByRole("button", { name: "Fechar" }).first().click();
    await expect(dialog).toBeHidden();
  });

  test("troca o master depois de confirmar o e-mail", async ({ page }) => {
    const preview = await openTransferDialog(page, candidateEmail);
    await expect(preview.getByText("Passa para o novo master")).toBeVisible({ timeout: 30_000 });
    await expect(preview.getByText(candidateName, { exact: true })).toBeVisible();
    await expect(preview.getByText("Vencida")).toBeVisible();

    // Overflow e alvos de toque medem o diálogo aberto; a checagem de movimento recarrega a página e o fecha.
    await runResponsiveChecks(page, {
      touchTargets: { selector: '[role="dialog"] form input, [role="dialog"] form button' },
    });

    const dialog = await openTransferDialog(page, candidateEmail);
    await expect(dialog.getByText("Passa para o novo master")).toBeVisible({ timeout: 30_000 });

    const confirmButton = dialog.getByRole("button", { name: "Tornar master" });
    await expect(confirmButton).toBeDisabled();
    const emailInput = dialog.getByLabel(/para confirmar/);
    await emailInput.fill("outro@example.com");
    await expect(confirmButton).toBeDisabled();
    await emailInput.fill(` ${candidateEmail.toUpperCase()} `);
    await expect(confirmButton).toBeEnabled();

    await confirmButton.click();
    await page.waitForURL(new RegExp(`/backoffice/clients/${created.candidateProfileId}`), { timeout: 30_000 });

    const prisma = getPrisma();
    const [team, candidate, previousMaster, subscriptions] = await Promise.all([
      prisma.team.findUnique({ where: { id: created.teamId! }, select: { masterId: true } }),
      prisma.profile.findUnique({
        where: { id: created.candidateProfileId! },
        select: { isMaster: true, managerId: true, subscriptionStatus: true },
      }),
      prisma.profile.findUnique({
        where: { id: created.masterProfileId! },
        select: { isMaster: true, managerId: true },
      }),
      prisma.profileSubscription.findMany({
        where: { profileId: { in: [created.masterProfileId!, created.candidateProfileId!] } },
        select: { profileId: true, subscriptionStatus: true },
      }),
    ]);

    expect(team?.masterId).toBe(created.candidateProfileId);
    expect(candidate).toEqual({ isMaster: true, managerId: null, subscriptionStatus: "past_due" });
    expect(previousMaster).toEqual({ isMaster: false, managerId: created.candidateProfileId });
    expect(subscriptions).toEqual([{ profileId: created.candidateProfileId, subscriptionStatus: "past_due" }]);

    const candidateMembership = await prisma.teamMember.findFirst({
      where: { teamId: created.teamId!, profileId: created.candidateProfileId! },
      select: { role: true },
    });
    expect(candidateMembership?.role).toBe("manager");
  });
});
