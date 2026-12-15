/**
 * app/oauth/mcp/consent/page.tsx
 *
 * Cobertura:
 * - Usuário não autenticado é redirecionado para `/sign-in` preservando a query string OAuth em `next`.
 * - Usuário autenticado visualiza cliente MCP, conta logada, permissões expansíveis, toggle de todos os times atuais e futuros e busca.
 * - Configurar inline estilo Vercel: checkbox de todos os times, chips removíveis, seleção específica, escopos, revogar acesso e voltar/salvar.
 * - Funções reais de Recusar (redirect com `error=access_denied&state=...`) e Trocar de conta (logout server-side + limpeza de cookie + redirect `/sign-in?next=...`).
 * - Responsividade mobile-first (`runResponsiveChecks`), sem overflow em 360/375 e touch targets >= 44×44.
 */

import { expect, test } from "@playwright/test";
import { injectE2eAuthCookie } from "../../fixtures/auth";
import { disconnectPrisma, findE2eMasterProfile } from "../../support/db";
import { E2E_MASTER_EMAIL, E2E_TEAM_NAME } from "../../support/e2e-ids";
import { runResponsiveChecks } from "../../support/responsive";

const OAUTH_QUERY =
  "?client_id=antigravity-mcp&client_name=Google+Antigravity&client_uri=https%3A%2F%2Fantigravity.google&redirect_uri=http%3A%2F%2F127.0.0.1%3A4321%2Fcallback&state=e2e-state";

const KNOWN_NOISE_URL_PATTERNS = [
  "realtime/auth-token",
  "_vercel/insights",
  "_vercel/speed-insights",
  "/monitoring?",
];

function isKnownNoiseUrl(url: string): boolean {
  return KNOWN_NOISE_URL_PATTERNS.some((pattern) => url.includes(pattern));
}

function isGenericResourceLoadMessage(message: string): boolean {
  return (
    message.startsWith("Failed to load resource:") ||
    message.startsWith("Refused to execute script")
  );
}

test.describe("app/oauth/mcp/consent", () => {
  test.afterAll(async () => {
    await disconnectPrisma();
  });

  test("redireciona usuário sem sessão para /sign-in preservando query OAuth", async ({
    page,
  }) => {
    await page.goto(`/oauth/mcp/consent${OAUTH_QUERY}`);
    await expect(page).toHaveURL(/\/sign-in\?next=%2Foauth%2Fmcp%2Fconsent/);
  });

  test("renderiza consentimento estilo Vercel, alterna todos os times, configura inline e autoriza sem erros", async ({
    context,
    page,
  }) => {
    await injectE2eAuthCookie(context);
    const profile = await findE2eMasterProfile();
    if (!profile) {
      throw new Error("Seed E2E ausente — rode `bun run db:seed:e2e`");
    }

    const consoleErrors: string[] = [];
    const failedResponses: string[] = [];

    page.on("console", (msg) => {
      if (msg.type() === "error" && !isGenericResourceLoadMessage(msg.text())) {
        consoleErrors.push(msg.text());
      }
    });
    page.on("response", (response) => {
      if (response.status() >= 400 && !isKnownNoiseUrl(response.url())) {
        failedResponses.push(`${response.status()} ${response.url()}`);
      }
    });

    await page.goto(`/oauth/mcp/consent${OAUTH_QUERY}`);

    await expect(
      page.getByRole("heading", {
        name: /Google Antigravity está solicitando acesso ao MCP do Corretor Studio com sua conta/i,
      }),
    ).toBeVisible();
    await expect(page.getByRole("main").getByText(E2E_MASTER_EMAIL)).toBeVisible();
    await expect(page.getByText("antigravity.google")).toBeVisible();

    // Expande permissões de leitura e escrita
    await page.getByRole("button", { name: /Permissões de leitura e escrita/i }).click();
    await expect(page.getByText("Leads (escrita)")).toBeVisible();

    // Alterna acesso a todos os times atuais e futuros direto na visão principal
    await page.getByRole("checkbox", { name: /Acesso a todos os times atuais e futuros/i }).click();
    await expect(page.getByText("Todos os times atuais e futuros", { exact: true })).toBeVisible();

    // Abre Configurar inline (estilo Vercel) e personaliza escopos
    await expect(page.getByText(E2E_TEAM_NAME)).toBeVisible();
    await page.getByRole("button", { name: "Configurar" }).first().click();
    await expect(
      page.getByRole("heading", { name: /Configurar Google Antigravity/i }),
    ).toBeVisible();

    await page.getByRole("checkbox", { name: /Acesso a todos os times atuais e futuros/i }).click();
    await expect(page.getByRole("button", { name: `Remover ${E2E_TEAM_NAME}` })).toBeVisible();

    await page.getByRole("button", { name: /Escopos concedidos aos times/i }).click();
    await page.getByRole("button", { name: "Somente leitura", exact: true }).click();
    await page.getByRole("button", { name: "Salvar alterações" }).click();
    await expect(page.getByText(/Autorizado · Somente leitura/i)).toBeVisible();

    // Busca sem resultado e restauração
    const searchInput = page.getByLabel("Buscar times");
    await searchInput.fill("time-inexistente-xyz");
    await expect(page.getByText(/Nenhum time encontrado/i)).toBeVisible();
    await page.getByRole("button", { name: "Limpar busca" }).first().click();
    await expect(page.getByText(E2E_TEAM_NAME)).toBeVisible();

    // Autoriza acesso
    await page.getByRole("button", { name: "Permitir acesso" }).click();
    await expect(page.getByText(/Autorização confirmada/i)).toBeVisible();

    // Testa Revogar acesso dentro de Configurar (desabilita Permitir acesso)
    await page.getByRole("button", { name: "Configurar" }).first().click();
    await page.getByRole("button", { name: "Revogar acesso" }).click();
    await expect(page.getByRole("button", { name: "Permitir acesso" })).toBeDisabled();

    expect(consoleErrors).toEqual([]);
    expect(failedResponses).toEqual([]);
  });

  test("executa recusa real redirecionando para redirect_uri com access_denied e state", async ({
    context,
    page,
  }) => {
    await injectE2eAuthCookie(context);
    const profile = await findE2eMasterProfile();
    if (!profile) {
      throw new Error("Seed E2E ausente — rode `bun run db:seed:e2e`");
    }

    await page.route("http://127.0.0.1:4321/**", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "text/html",
        body: "<html><body>Callback recebido</body></html>",
      });
    });

    await page.goto(`/oauth/mcp/consent${OAUTH_QUERY}`);
    await page.getByRole("button", { name: "Recusar" }).click();

    await expect(page).toHaveURL(
      /http:\/\/127\.0\.0\.1:4321\/callback\?.*error=access_denied.*state=e2e-state/,
    );
  });

  test("executa logout real ao trocar de conta e limpa a sessão", async ({ context, page }) => {
    await injectE2eAuthCookie(context);
    const profile = await findE2eMasterProfile();
    if (!profile) {
      throw new Error("Seed E2E ausente — rode `bun run db:seed:e2e`");
    }

    await page.goto(`/oauth/mcp/consent${OAUTH_QUERY}`);
    await page.getByRole("button", { name: "Trocar de conta" }).click();

    await expect(page).toHaveURL(/\/sign-in\?next=%2Foauth%2Fmcp%2Fconsent/);

    // Sessão foi realmente limpa no servidor — voltar à tela exige login novamente
    await page.goto(`/oauth/mcp/consent${OAUTH_QUERY}`);
    await expect(page).toHaveURL(/\/sign-in\?next=%2Foauth%2Fmcp%2Fconsent/);
  });

  test("integra fluxo PKCE real via /api/oauth/mcp/consent e redireciona com code e state", async ({
    context,
    page,
  }) => {
    await injectE2eAuthCookie(context);
    const profile = await findE2eMasterProfile();
    if (!profile) {
      throw new Error("Seed E2E ausente — rode `bun run db:seed:e2e`");
    }

    let postedTeamIds: string[] = [];

    await page.route("**/api/oauth/mcp/consent*", async (route) => {
      const req = route.request();
      if (req.method() === "GET") {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            clientName: "Claude Desktop (PKCE)",
            clientId: "cs_mcp_e2e_pkce",
            scopes: ["leads:read", "leads:write", "simulator:read"],
            user: { profileId: profile.id, name: profile.fullName, email: profile.email },
            teams: [{ id: profile.id, name: E2E_TEAM_NAME, role: "master" }],
          }),
        });
        return;
      }

      if (req.method() === "POST") {
        const body = req.postDataJSON() as { teamIds?: string[]; codeChallenge?: string };
        postedTeamIds = Array.isArray(body.teamIds) ? body.teamIds : [];
        expect(body.codeChallenge).toBe("challenge-s256-e2e");
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ code: "auth_code_e2e_123" }),
        });
        return;
      }

      await route.continue();
    });

    await page.route("http://127.0.0.1:4321/**", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "text/html",
        body: "<html><body>OAuth Code recebido</body></html>",
      });
    });

    await page.goto(
      "/oauth/mcp/consent?client_id=cs_mcp_e2e_pkce&redirect_uri=http%3A%2F%2F127.0.0.1%3A4321%2Fcallback&code_challenge=challenge-s256-e2e&code_challenge_method=S256&state=pkce-state&scope=leads%3Aread+simulator%3Aread",
    );

    await expect(
      page.getByRole("heading", {
        name: /Claude Desktop \(PKCE\) está solicitando acesso ao MCP do Corretor Studio com sua conta/i,
      }),
    ).toBeVisible();

    await page.getByRole("button", { name: "Permitir acesso" }).click();

    await expect(page).toHaveURL(
      /http:\/\/127\.0\.0\.1:4321\/callback\?.*code=auth_code_e2e_123.*state=pkce-state/,
    );
    expect(postedTeamIds.length).toBeGreaterThan(0);
  });

  test("responsivo: mobile-first sem overflow, touch targets e reduced-motion", async ({
    context,
    page,
  }) => {
    await injectE2eAuthCookie(context);
    const profile = await findE2eMasterProfile();
    if (!profile) {
      throw new Error("Seed E2E ausente — rode `bun run db:seed:e2e`");
    }

    await page.goto(`/oauth/mcp/consent${OAUTH_QUERY}`);
    await expect(
      page.getByRole("heading", {
        name: /Google Antigravity está solicitando acesso ao MCP do Corretor Studio com sua conta/i,
      }),
    ).toBeVisible();

    await runResponsiveChecks(page);
  });
});
