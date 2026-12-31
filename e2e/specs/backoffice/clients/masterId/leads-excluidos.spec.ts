import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { injectE2eAuthCookie } from "../../../../fixtures/auth";
import { disconnectPrisma, findE2eMasterProfile, getPrisma } from "../../../../support/db";
import { hardDeleteLeadsByIds } from "../../../../support/lead-hard-delete";
import { runResponsiveChecks } from "../../../../support/responsive";

/** Lixeira do cliente: coluna Time e restauração de time excluído com confirmação. */
test.describe("app/backoffice/(app)/clients/[masterId]/leads-excluidos", () => {
  test.setTimeout(120_000);

  const token = randomUUID().slice(0, 8).toUpperCase();
  const teamName = `Time Excluido ${token}`;
  const leadName = `Lead Time Excluido ${token}`;
  let backofficeSupabaseId = "";
  let backofficeEmail = "";
  let backofficeProfileId: string | null = null;
  let masterId = "";
  let teamId: string | null = null;
  const leadIds: string[] = [];

  test.beforeAll(async () => {
    const prisma = getPrisma();
    const master = await findE2eMasterProfile();
    if (!master) throw new Error("Seed E2E ausente — rode `bun run db:seed:e2e`");
    masterId = master.id;

    backofficeSupabaseId = randomUUID();
    backofficeEmail = `e2e.backoffice.cliente.${Date.now()}@example.com`;
    const profile = await prisma.profile.create({
      data: {
        supabaseId: backofficeSupabaseId,
        email: backofficeEmail,
        fullName: "E2E Backoffice Cliente",
        role: "backoffice",
        isMaster: false,
      },
      select: { id: true },
    });
    backofficeProfileId = profile.id;
    await prisma.backofficeUser.create({
      data: { profileId: profile.id, email: backofficeEmail, fullAccess: true, isActive: true },
    });

    // Time excluído do próprio cliente, com um lead excluído dentro dele.
    const team = await prisma.team.create({
      data: { name: teamName, masterId: master.id, deletedAt: new Date() },
      select: { id: true },
    });
    teamId = team.id;
    const lead = await prisma.lead.create({
      data: {
        leadCode: `E2ETIM${token}`,
        managerId: master.id,
        teamId: team.id,
        status: "new_opportunity",
        name: leadName,
        createdBy: master.id,
        updatedBy: master.id,
        deletedAt: new Date(),
        deletedByProfileId: master.id,
        purgeAfter: new Date(Date.now() + 30 * 24 * 60 * 60_000),
      },
      select: { id: true },
    });
    leadIds.push(lead.id);
  });

  test.afterAll(async () => {
    const prisma = getPrisma();
    await hardDeleteLeadsByIds(prisma, leadIds).catch(() => null);
    if (teamId) await prisma.team.deleteMany({ where: { id: teamId } }).catch(() => null);
    if (backofficeProfileId) {
      await prisma.backofficeUser.deleteMany({ where: { profileId: backofficeProfileId } }).catch(() => null);
      await prisma.profile.deleteMany({ where: { id: backofficeProfileId } }).catch(() => null);
    }
    await disconnectPrisma();
  });

  test.beforeEach(async ({ context }) => {
    await injectE2eAuthCookie(context, { supabaseId: backofficeSupabaseId, email: backofficeEmail });
  });

  test("mostra o time e restaura o time excluído após confirmar", async ({ page }) => {
    await page.goto(`/backoffice/clients/${masterId}/leads-excluidos?q=${token}`);
    await expect(page.getByRole("heading", { name: "Leads excluídos" })).toBeVisible({ timeout: 60_000 });

    const row = page.getByRole("row", { name: new RegExp(leadName) });
    await expect(row.getByRole("cell", { name: teamName, exact: true })).toBeVisible();

    await row.getByRole("button", { name: `Mais ações para ${leadName}` }).click();
    await expect(page.getByRole("menuitem", { name: "Ver lead completo" })).toBeVisible();
    await expect(page.getByRole("menuitem", { name: "Excluir definitivamente" })).toHaveCount(0);
    await page.getByRole("menuitem", { name: "Restaurar time" }).click();
    const dialog = page.getByRole("alertdialog");
    await expect(dialog).toContainText("Os leads continuam na lixeira até serem restaurados.");
    await expect(dialog).toContainText("A cobrança do cliente é recalculada.");
    await dialog.getByRole("button", { name: "Restaurar time" }).click();

    await expect(page.getByText("Time restaurado.")).toBeVisible();
    const restored = await getPrisma().team.findUnique({ where: { id: teamId ?? "" }, select: { deletedAt: true } });
    expect(restored?.deletedAt).toBeNull();
  });

  test("layout responsivo sem rolagem horizontal", async ({ page }) => {
    await page.goto(`/backoffice/clients/${masterId}/leads-excluidos`);
    await expect(page.getByRole("heading", { name: "Leads excluídos" })).toBeVisible({ timeout: 60_000 });
    await runResponsiveChecks(page);
  });
});
