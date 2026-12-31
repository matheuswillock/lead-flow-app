import { describe, expect, it } from "bun:test"
import { readdir, readFile, stat } from "node:fs/promises"
import { join, resolve } from "node:path"

const repositoryRoot = resolve(import.meta.dir, "../../../..")

const BOUNDARY_DIRS = [
  "lib/dialer-provider",
  "app/api/useCases/dialer",
  "app/api/services/dialer",
  "app/api/infra/data/repositories/dialer",
  "app/api/v1/backoffice/dialer",
  "app/api/webhooks/dialer",
  "app/api/internal/dialer-bridge",
]

const FORBIDDEN_PROVIDER_PATTERN = /\b(?:3cplus|threecplus|vox-socket)\b|3c\.plus|socket\.3c/i

async function collectFiles(dir: string): Promise<string[]> {
  try {
    const info = await stat(dir)
    if (!info.isDirectory()) return []
  } catch {
    return []
  }

  const entries = await readdir(dir, { withFileTypes: true })
  const nested = await Promise.all(
    entries.map(async (entry) => {
      const fullPath = join(dir, entry.name)
      if (entry.isDirectory()) return collectFiles(fullPath)
      if (!/\.(?:ts|tsx)$/.test(entry.name)) return []
      if (/\.test\.(?:ts|tsx)$/.test(entry.name)) return []
      return [fullPath]
    }),
  )
  return nested.flat()
}

describe("dialer provider boundary", () => {
  it("keeps concrete provider identifiers isolated inside app/api/infra/providers/dialer", async () => {
    const violations: string[] = []

    for (const relativeDir of BOUNDARY_DIRS) {
      const files = await collectFiles(resolve(repositoryRoot, relativeDir))
      for (const file of files) {
        // O sanitizador precisa conhecer os padrões do provedor para mascará-los em mensagens de erro.
        if (file.endsWith("lib\\dialer-provider\\error-sanitizer.ts") || file.endsWith("lib/dialer-provider/error-sanitizer.ts")) {
          continue
        }
        const content = await readFile(file, "utf8")
        if (FORBIDDEN_PROVIDER_PATTERN.test(content)) {
          violations.push(file.slice(repositoryRoot.length + 1))
        }
      }
    }

    expect(violations).toEqual([])
  })
})
