/**
 * app/[supabaseId]/integrations/page.tsx
 *
 * SPEC 15 (Hub de Integrações) — T-15.4, T-15.7.
 *
 * Cobertura:
 * - O hub carrega sem erro de console e mostra as três entradas (Catálogo de
 *   API, Webhooks, Pixel).
 * - Webhooks e Pixel navegam para a subpágina própria.
 * - Catálogo de API navega para a página própria (SPEC 14: recurso "Horários
 *   disponíveis").
 * - Sem overflow horizontal em 360px.
 */

import { expect, test, type Page } from "@playwright/test";
import { injectE2eAuthCookie } from "../../fixtures/auth";
import { E2E_MASTER_SUPABASE_ID } from "../../support/e2e-ids";
import { disconnectPrisma, findE2eMasterProfile, getPrisma } from "../../support/db";
import { runResponsiveChecks } from "../../support/responsive";
import { WHATS_NEW_VERSION } from "../../../components/whats-new-modal";

async function grantFeatureBeta(profileId: string, slug: "integration" | "radar") {
  const prisma = getPrisma();
  const feature = await prisma.backofficeFeature.findUnique({ where: { slug }, select: { id: true } });
  if (!feature) {
    throw new Error(`Feature ${slug} ausente no catálogo — rode \`bun run db:seed:e2e\``);
  }

  await prisma.backofficeFeatureGrant.upsert({
    where: {
      featureId_profileId_grantType: {
        featureId: feature.id,
        profileId,
        grantType: "BETA",
      },
    },
    create: {
      featureId: feature.id,
      profileId,
      grantType: "BETA",
      isActive: true,
      betaTeamScope: "ALL_TEAMS",
    },
    update: {
      isActive: true,
      betaTeamScope: "ALL_TEAMS",
    },
  });
}

/**
 * Ruído de ambiente sem relação com a página: Realtime fica desligado no
 * Postgres local "db-only" (`/api/v1/realtime/auth-token` 401), os scripts de
 * Vercel Analytics e Speed Insights não existem fora de um deploy Vercel
 * (`/_vercel/insights` e `/_vercel/speed-insights` 404), e o tunnelRoute do Sentry
 * (`next.config.ts:114`, `/monitoring`, só ativo em build de produção) devolve
 * 401 com o DSN placeholder do `.env.test`. São as únicas origens conhecidas de
 * resposta >= 400 nesta página — qualquer outra é reprovada (achado de revisão
 * R15-10: filtrar pela mensagem de console genérica "Failed to load resource"
 * escondia um 403/500 real vindo da própria página).
 */
const KNOWN_NOISE_URL_PATTERNS = [
  "realtime/auth-token",
  "_vercel/insights",
  "_vercel/speed-insights",
  "/monitoring?",
];

function isKnownNoiseUrl(url: string): boolean {
  return KNOWN_NOISE_URL_PATTERNS.some((pattern) => url.includes(pattern));
}

/** Mensagem de console que não é o eco genérico de um recurso de rede (esse já é coberto por `page.on("response")`). */
function isGenericResourceLoadMessage(message: string): boolean {
  return message.startsWith("Failed to load resource:") || message.startsWith("Refused to execute script");
}

/**
 * O hub hidrata depois do `domcontentloaded` (esqueleto → cards); um clique nesse intervalo se perde.
 * Repete o clique até a navegação acontecer, como um usuário que clica de novo.
 */
async function clickUntilNavigated(page: Page, linkName: RegExp, urlPattern: RegExp) {
  await expect(async () => {
    await page.locator("main").getByRole("link", { name: linkName }).click();
    await expect(page).toHaveURL(urlPattern, { timeout: 3_000 });
  }).toPass({ timeout: 30_000 });
}

test.describe("app/[supabaseId]/integrations", () => {
  test.describe.configure({ mode: "serial" });

  test.beforeEach(async ({ context }) => {
    await injectE2eAuthCookie(context);
    const profile = await findE2eMasterProfile();
    if (!profile) {
      throw new Error("Seed E2E ausente — rode `bun run db:seed:e2e`");
    }
    await grantFeatureBeta(profile.id, "integration");
    await grantFeatureBeta(profile.id, "radar");
    // Evita o dialog de novidades interceptar cliques na primeira carga.
    await context.addInitScript(
      ({ version, supabaseId }) => {
        window.localStorage.setItem(`whats-new:seen:${version}:${supabaseId}`, "true");
      },
      { version: WHATS_NEW_VERSION, supabaseId: E2E_MASTER_SUPABASE_ID },
    );
  });

  test.afterAll(async () => {
    await disconnectPrisma();
  });

  test("carrega sem erro e mostra as três entradas do hub", async ({ page }) => {
    const consoleErrors: string[] = [];
    const unexpectedFailedResponses: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error" && !isGenericResourceLoadMessage(msg.text())) {
        consoleErrors.push(msg.text());
      }
    });
    page.on("response", (response) => {
      if (response.status() >= 400 && !isKnownNoiseUrl(response.url())) {
        unexpectedFailedResponses.push(`${response.status()} ${response.url()}`);
      }
    });

    await page.goto(`/${E2E_MASTER_SUPABASE_ID}/integrations`, { waitUntil: "domcontentloaded" });
    const main = page.locator("main");

    await expect(page.getByRole("heading", { name: "Integrações", exact: true })).toBeVisible({ timeout: 30_000 });
    await expect(main.getByText("Catálogo de API", { exact: true })).toBeVisible();
    await expect(main.getByText("Webhooks", { exact: true })).toBeVisible();
    await expect(main.getByText("Pixel", { exact: true })).toBeVisible();
    await expect(main.getByText("Horários disponíveis")).toBeVisible();

    expect(consoleErrors, `Erros de console: ${consoleErrors.join(" | ")}`).toEqual([]);
    expect(
      unexpectedFailedResponses,
      `Respostas >= 400 não esperadas: ${unexpectedFailedResponses.join(" | ")}`
    ).toEqual([]);
  });

  test("Catálogo de API navega para a página própria do catálogo", async ({ page }) => {
    await page.goto(`/${E2E_MASTER_SUPABASE_ID}/integrations`, { waitUntil: "domcontentloaded" });

    await clickUntilNavigated(page, /^Catálogo de API/, new RegExp(`/${E2E_MASTER_SUPABASE_ID}/integrations/api-catalog$`));
    await expect(page.getByRole("heading", { name: "Catálogo de API", exact: true })).toBeVisible({ timeout: 30_000 });
  });

  test("Webhooks navega para a página de entrada de webhooks", async ({ page }) => {
    await page.goto(`/${E2E_MASTER_SUPABASE_ID}/integrations`, { waitUntil: "domcontentloaded" });

    await clickUntilNavigated(page, /^Webhooks/, new RegExp(`/${E2E_MASTER_SUPABASE_ID}/integrations/webhooks$`));
    await expect(page.getByRole("heading", { name: "Webhooks" })).toBeVisible({ timeout: 30_000 });
  });

  test("Pixel navega para a página própria do Pixel", async ({ page }) => {
    await page.goto(`/${E2E_MASTER_SUPABASE_ID}/integrations`, { waitUntil: "domcontentloaded" });

    await clickUntilNavigated(page, /^Pixel/, new RegExp(`/${E2E_MASTER_SUPABASE_ID}/integrations/pixel$`));
    await expect(page.getByRole("heading", { name: "Pixel", exact: true })).toBeVisible({ timeout: 30_000 });
  });

  test("responsivo: mobile-first sem overflow, touch targets e reduced-motion", async ({ page }) => {
    await page.goto(`/${E2E_MASTER_SUPABASE_ID}/integrations`, { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { name: "Integrações", exact: true })).toBeVisible({ timeout: 30_000 });
    await runResponsiveChecks(page);
  });
});
