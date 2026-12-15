import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { injectE2eAuthCookie } from "../../../fixtures/auth";
import { disconnectPrisma, getPrisma } from "../../../support/db";
import { runResponsiveChecks } from "../../../support/responsive";
import { signE2eJwt } from "../../../../lib/e2e/e2e-jwt";

function uniqueEmail(prefix: string): string {
  return `${prefix}.${Date.now()}.${Math.random().toString(36).slice(2, 8)}@example.com`;
}

test.describe("app/backoffice/(app)/clients/[masterId] — busca de time no dialog Adicionar usuário", () => {
  test.setTimeout(120_000);

  let backofficeProfileId: string | null = null;
  let masterProfileId: string | null = null;
  let createdMemberProfileId: string | null = null;
  const createdTeamIds: string[] = [];

  let backofficeSupabaseId = "";
  let backofficeEmail = "";
  let masterName = "";
  let selectTeamId = "";

  test.beforeAll(async () => {
    const prisma = getPrisma();
    const suffix = randomUUID().slice(0, 8);

    backofficeSupabaseId = randomUUID();
    backofficeEmail = uniqueEmail("e2e.backoffice.add-member-team");
    const backofficeProfile = await prisma.profile.create({
      data: {
        supabaseId: backofficeSupabaseId,
        email: backofficeEmail,
        fullName: "E2E Backoffice Add Member Team",
        role: "backoffice",
        isMaster: false,
      },
      select: { id: true, email: true },
    });
    backofficeProfileId = backofficeProfile.id;

    await prisma.backofficeUser.create({
      data: {
        profileId: backofficeProfile.id,
        email: backofficeProfile.email,
        fullAccess: true,
        isActive: true,
      },
    });

    masterName = `E2E Cliente Busca Time ${suffix}`;
    const masterProfile = await prisma.profile.create({
      data: {
        supabaseId: randomUUID(),
        email: uniqueEmail("e2e.master.add-member-team"),
        fullName: masterName,
        role: "manager",
        isMaster: true,
        hasPermanentSubscription: true,
      },
      select: { id: true },
    });
    masterProfileId = masterProfile.id;

    const teamNames = [
      "A Classe Alta",
      "All Blue",
      "Boulevard",
      "CPR",
      "Delta 01",
      "Delta 02",
      "Delta 03",
      "FEX",
      "FEX",
      "Fusion Adm",
      "Implementação",
      "Medrado Seguros",
      "Norte 01",
      "Norte 02",
      "Oeste 01",
      "Padrão 01",
      "Prime 01",
      "Select 1.0",
      "Sul 01",
    ];

    for (const [index, name] of teamNames.entries()) {
      const team = await prisma.team.create({
        data: {
          name,
          masterId: masterProfile.id,
          isDefault: index === 0,
        },
        select: { id: true, name: true },
      });
      createdTeamIds.push(team.id);
      if (team.name === "Select 1.0") {
        selectTeamId = team.id;
      }
    }
  });

  test.afterAll(async () => {
    const prisma = getPrisma();
    if (createdTeamIds.length > 0) {
      await prisma.teamMember
        .deleteMany({ where: { teamId: { in: createdTeamIds } } })
        .catch(() => null);
      await prisma.team
        .deleteMany({ where: { id: { in: createdTeamIds } } })
        .catch(() => null);
    }
    if (createdMemberProfileId) {
      await prisma.profile
        .deleteMany({ where: { id: createdMemberProfileId } })
        .catch(() => null);
    }
    if (masterProfileId) {
      await prisma.profile
        .deleteMany({ where: { id: masterProfileId } })
        .catch(() => null);
    }
    if (backofficeProfileId) {
      await prisma.backofficeUser
        .deleteMany({ where: { profileId: backofficeProfileId } })
        .catch(() => null);
      await prisma.profile
        .deleteMany({ where: { id: backofficeProfileId } })
        .catch(() => null);
    }
    await disconnectPrisma();
  });

  test.beforeEach(async ({ context, baseURL }) => {
    const token = signE2eJwt({ supabaseId: backofficeSupabaseId, email: backofficeEmail });
    await injectE2eAuthCookie(context, {
      token,
      baseUrl: baseURL ?? "http://127.0.0.1:3000",
    });
  });

  test("permite digitar e buscar o time 'Select 1.0' no dialog Adicionar usuário", async ({ page }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await page.goto(`/backoffice/clients/${masterProfileId}?tab=teams`);
    await expect(page.getByText(masterName).first()).toBeVisible({ timeout: 60_000 });

    await page.getByRole("button", { name: "Adicionar usuário" }).click();

    const dialog = page.getByRole("dialog", { name: "Adicionar usuário" });
    await expect(dialog.getByRole("heading", { name: "Adicionar usuário" })).toBeVisible({
      timeout: 30_000,
    });

    const memberEmail = uniqueEmail("e2e.amanda.select10");
    await dialog.getByLabel("Nome completo *").fill("Amanda Almeida");
    await dialog.getByLabel("E-mail *").fill(memberEmail);

    const teamTrigger = dialog.getByRole("combobox", { name: "Time *" });
    await expect(teamTrigger).toBeVisible();
    await teamTrigger.click();

    const searchInput = page.getByPlaceholder("Buscar time...");
    await expect(searchInput).toBeVisible({ timeout: 10_000 });

    // Verifica que times com nomes duplicados ("FEX") não colidem na busca.
    await searchInput.fill("FEX");
    await expect(page.getByRole("option", { name: "FEX" })).toHaveCount(2);

    await searchInput.fill("Select 1.0");

    const selectOption = page.getByRole("option", { name: "Select 1.0" });
    await expect(selectOption).toBeVisible();
    await selectOption.click();

    await expect(teamTrigger).toContainText("Select 1.0");

    const submitButton = dialog.getByRole("button", { name: "Adicionar usuário" });
    await expect(submitButton).toBeEnabled();

    let capturedPayload: { teamId?: string; fullName?: string; email?: string } | null = null;
    await page.route(`**/backoffice/platform-users/${masterProfileId}/members`, async (route) => {
      if (route.request().method() === "POST") {
        capturedPayload = route.request().postDataJSON() as {
          teamId?: string;
          fullName?: string;
          email?: string;
        };
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            isValid: true,
            successMessages: ["Convite enviado ao usuário"],
            errorMessages: [],
            result: { kind: "invited" },
          }),
        });
        return;
      }
      await route.continue();
    });

    await submitButton.click();

    await expect.poll(() => capturedPayload).not.toBeNull();
    expect(capturedPayload?.teamId).toBe(selectTeamId);
    expect(capturedPayload?.fullName).toBe("Amanda Almeida");
    expect(capturedPayload?.email).toBe(memberEmail);

    await expect(dialog).not.toBeVisible({ timeout: 10_000 });

    await page.getByRole("button", { name: "Adicionar usuário" }).click();
    await expect(dialog.getByRole("heading", { name: "Adicionar usuário" })).toBeVisible({
      timeout: 30_000,
    });
    await runResponsiveChecks(page, {
      touchTargets: { selector: '[role="dialog"] [role="combobox"]' },
    });
    expect(pageErrors).toEqual([]);
  });
});
