import { describe, expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import path from "node:path"

import { getLeadStatusStageColor, leadStatusLabels } from "./lead-status"

const ROOT = process.cwd()

// Estágios de encerramento negativo compartilham o vermelho de propósito: o
// significado é o mesmo (lead saiu do funil) e o rótulo do badge os diferencia.
const SHARED_HUE_GROUPS = [["disqualified", "opportunityLost", "operator_denied"]]

function readLightStageTokens(): Record<string, string> {
  const design = readFileSync(path.join(ROOT, "DESIGN.md"), "utf8")
  const block = design.match(/<!-- TOKENS:LIGHT:START -->([\s\S]*?)<!-- TOKENS:LIGHT:END -->/)
  if (!block) throw new Error("DESIGN.md sem bloco TOKENS:LIGHT")
  const json = block[1].match(/```json\s*([\s\S]*?)```/)
  if (!json) throw new Error("DESIGN.md sem JSON em TOKENS:LIGHT")
  return JSON.parse(json[1]) as Record<string, string>
}

describe("leadStatusLabels", () => {
  test("usa acentuação PT-BR nos nomes de estágio exibidos no CRM", () => {
    expect(leadStatusLabels.pricingRequest).toBe("Cotação")
    expect(leadStatusLabels.offerNegotiation).toBe("Negociação")
    expect(leadStatusLabels.contract_finalized).toBe("Negócio fechado")
  })
})

describe("cores dos estágios do pipeline", () => {
  const tokens = readLightStageTokens()
  const statuses = Object.keys(leadStatusLabels)

  function hueOf(status: string): string {
    const match = getLeadStatusStageColor(status).match(/^var\((--stage-[a-z-]+)\)$/)
    if (!match) throw new Error(`Estágio ${status} sem token --stage-*`)
    const hex = tokens[match[1]]
    if (!hex) throw new Error(`Token ${match[1]} ausente em DESIGN.md`)
    return hex.toLowerCase()
  }

  test("todo estágio resolve para um token definido no DESIGN.md", () => {
    for (const status of statuses) {
      expect(hueOf(status)).toMatch(/^#[0-9a-f]{6}$/)
    }
  })

  test("estágios com significados diferentes não compartilham a mesma cor", () => {
    const byHue = new Map<string, string[]>()
    for (const status of statuses) {
      const hue = hueOf(status)
      byHue.set(hue, [...(byHue.get(hue) ?? []), status])
    }

    const collisions = [...byHue.values()].filter((group) => {
      if (group.length < 2) return false
      return !SHARED_HUE_GROUPS.some(
        (allowed) => group.length === allowed.length && group.every((status) => allowed.includes(status)),
      )
    })

    expect(collisions).toEqual([])
  })
})
