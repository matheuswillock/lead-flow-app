import { expect, test, type Page } from "@playwright/test";
import { WHATS_NEW_VERSION } from "../../../components/whats-new-modal";
import { injectE2eAuthCookie } from "../../fixtures/auth";
import { E2E_MASTER_SUPABASE_ID } from "../../support/e2e-ids";
import { disconnectPrisma, findE2eMasterProfile, getPrisma } from "../../support/db";
import { runResponsiveChecks } from "../../support/responsive";

async function openSchedule(page: Page, teamName: string): Promise<void> {
  await page.getByRole("button", { name: `Editar o time ${teamName}`, exact: true }).first().click({ timeout: 60_000 });
  await page.getByRole("tab", { name: "Agendamento" }).click();
}

test.describe("configuração de duração de reuniões por time", () => {
  test.beforeEach(async ({ context }) => {
    await injectE2eAuthCookie(context);
    expect(await findE2eMasterProfile()).not.toBeNull();
    // Suprime o modal "Novidades": ele aplica aria-hidden no fundo e esconde
    // o heading da página (padrão das demais specs de produto).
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

  test("manager configura duração fixa e a interface permanece responsiva", async ({ page }) => {
    // Spec pesado (screenshots + responsive checks) na VPS self-hosted de 2 vCPU:
    // o timeout padrão de 30s estoura sob carga (medido na pipeline).
    test.setTimeout(120_000);
    await page.goto(`/${E2E_MASTER_SUPABASE_ID}/manager-users?aba=times`);
    // Fecha o modal "Novidades" se ele abrir: ele aplica aria-hidden no fundo
    // e esconde o heading da página (visto no report da pipeline).
    const novidades = page.getByRole("dialog", { name: /Novidades no Corretor Studio/ });
    if (await novidades.isVisible({ timeout: 5_000 }).catch(() => false)) {
      await page.getByRole("button", { name: "Close" }).click();
      await expect(novidades).toBeHidden({ timeout: 10_000 });
    }
    await expect(page.getByRole("heading", { level: 1, name: "Usuários e times" })).toBeVisible({ timeout: 60_000 });

    const team = await getPrisma().team.findFirst({
      where: { master: { supabaseId: E2E_MASTER_SUPABASE_ID }, deletedAt: null },
      select: { id: true, name: true },
    });
    expect(team).not.toBeNull();

    await openSchedule(page, team!.name);
    await page.screenshot({
      path: "test-results/team-schedule-settings/before/manage-team-desktop.png",
      fullPage: true,
    });

    const update = await page.request.put(`/api/v1/teams/${team!.id}/schedule-settings`, {
      headers: {
        "x-supabase-user-id": E2E_MASTER_SUPABASE_ID,
        "x-team-id": team!.id,
      },
      data: { durationMinutes: 45 },
    });
    expect(update.ok()).toBe(true);

    await page.reload();
    await openSchedule(page, team!.name);
    await expect(page.getByLabel("Duração dos slots de reunião")).toHaveText(/45 minutos/);
    await page.screenshot({
      path: "test-results/team-schedule-settings/after/manage-team-desktop.png",
      fullPage: true,
    });

    await runResponsiveChecks(page);

    await page.setViewportSize({ width: 360, height: 800 });
    await page.screenshot({
      path: "test-results/team-schedule-settings/after/manage-team-mobile.png",
      fullPage: true,
    });
  });
});
