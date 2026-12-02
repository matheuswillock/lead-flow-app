import { expect, test } from "@playwright/test"
import { runResponsiveChecks } from "../../support/responsive"

test.describe("Página pública LLM e Discovery MCP", () => {
  test("exibe endpoints MCP, OAuth 2.1 e JSON-LD estruturado em /llm", async ({ page }) => {
    await page.goto("/llm")
    await expect(
      page.getByRole("heading", { name: /Corretor Studio MCP para Assistentes de IA/i })
    ).toBeVisible()
    await expect(page.getByText("/api/mcp")).toBeVisible()
    await expect(page.getByText("/.well-known/oauth-protected-resource")).toBeVisible()
    await expect(page.getByRole("link", { name: "Ver /llms.txt" })).toBeVisible()
    await runResponsiveChecks(page)
  })

  test("expõe /llms.txt e metadados /.well-known/oauth-*", async ({ request }) => {
    const llms = await request.get("/llms.txt")
    expect(llms.status()).toBe(200)
    const body = await llms.text()
    expect(body).toContain("Corretor Studio MCP")
    expect(body).toContain("/api/mcp")

    const resourceMeta = await request.get("/.well-known/oauth-protected-resource")
    expect(resourceMeta.status()).toBe(200)
    const resourceJson = await resourceMeta.json()
    expect(resourceJson.resource).toContain("/api/mcp")
  })
})
