import { expect, test } from "@playwright/test";
import { injectE2eAuthCookie } from "../../../fixtures/auth";
import { getPrisma, disconnectPrisma, findE2eMasterProfile } from "../../../support/db";
import { runResponsiveChecks } from "../../../support/responsive";
import { WHATS_NEW_VERSION } from "../../../../components/whats-new-modal";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type PrismaAny = any;

test.describe("app/backoffice/(app)/clients/monthly-pix-offer", () => {
  test.setTimeout(90_000);

  let backofficeSupabaseId: string | null = null;
  let backofficeEmail: string | null = null;
  let backofficeProfileId: string | null = null;
  let originalMasterFlag = false;
  let masterId: string | null = null;

  test.beforeAll(async () => {
    const prisma: PrismaAny = getPrisma();
    const master = await findE2eMasterProfile();
    if (!master) throw new Error("Seed E2E ausente — rode `bun run db:seed:e2e`");
    masterId = master.id;

    const currentMaster = await prisma.profile.findUnique({
      where: { id: master.id },
      select: { hasMonthlyPixOffer: true },
    });
    originalMasterFlag = Boolean(currentMaster?.hasMonthlyPixOffer);

    const { randomUUID } = await import("node:crypto");
    backofficeSupabaseId = randomUUID();
    backofficeEmail = `e2e.monthly.pix.${Date.now()}@example.com`;
    const backofficeProfile = await prisma.profile.create({
      data: {
        supabaseId: backofficeSupabaseId,
        email: backofficeEmail,
        fullName: "E2E Backoffice",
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
  });

  test.afterAll(async () => {
    const prisma: PrismaAny = getPrisma();
    if (masterId) {
      await prisma.profile.update({
        where: { id: masterId },
        data: { hasMonthlyPixOffer: originalMasterFlag },
      });
    }
    if (backofficeProfileId) {
      await prisma.backofficeUser.deleteMany({ where: { profileId: backofficeProfileId } });
      await prisma.profile.deleteMany({ where: { id: backofficeProfileId } });
    }
    await disconnectPrisma();
  });

  test("lista masters com times, alterna liberação do plano mensal PIX e passa nos checks responsivos", async ({
    context,
    page,
  }) => {
    if (!backofficeSupabaseId || !backofficeEmail) throw new Error("Backoffice E2E não criado");

    await injectE2eAuthCookie(context, { supabaseId: backofficeSupabaseId, email: backofficeEmail });
    await context.addInitScript(
      ({ supabaseId, version }: { supabaseId: string; version: string }) => {
        window.localStorage.setItem(`whats-new:seen:${version}:${supabaseId}`, "true");
      },
      { supabaseId: backofficeSupabaseId, version: WHATS_NEW_VERSION },
    );
    await page.goto("/backoffice/clients/monthly-pix-offer", { waitUntil: "domcontentloaded" });

    await expect(page.getByRole("heading", { name: /Plano Mensal PIX/i })).toBeVisible();
    await runResponsiveChecks(page, "/backoffice/clients/monthly-pix-offer");

    const master = await findE2eMasterProfile();
    if (!master) throw new Error("Master E2E não encontrado");

    const toggle = page
      .getByRole("switch", { name: new RegExp(`Liberar plano mensal PIX para ${master.fullName}`, "i") })
      .first();
    await expect(toggle).toBeVisible();

    const wasChecked = (await toggle.getAttribute("aria-checked")) === "true";
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-checked", wasChecked ? "false" : "true");

    if (process.env.CAPTURE_PRINTS === "1") {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.screenshot({ path: ".playwright-prints/backoffice-monthly-pix-offer.png", fullPage: true });
    }

    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-checked", wasChecked ? "true" : "false");
  });
});
