import { describe, expect, test } from "bun:test"
import { fileURLToPath } from "node:url"
import {
  type ClientBundleGraph,
  createRepoClientBundleGraph,
  extractValueSpecifiers,
  findTargetChains,
  formatTargetChains,
  readFirstDirective,
  resolveImportSpecifier,
} from "./client-bundle-graph"

const REPO_ROOT = fileURLToPath(new URL("../../", import.meta.url))
const PRISMA_CLIENT_MODULE = "app/api/infra/data/prisma.ts"

function graphFromEdges(
  edges: Record<string, readonly string[]>,
  options: { roots: readonly string[]; boundaries?: readonly string[]; target: string },
): ClientBundleGraph {
  return {
    roots: options.roots,
    target: options.target,
    importsOf: (file) => edges[file] ?? [],
    isBoundary: (file) => (options.boundaries ?? []).includes(file),
  }
}

describe("findTargetChains (grafo em memória)", () => {
  test("encontra import direto do alvo", () => {
    const chains = findTargetChains(
      graphFromEdges({ "client.tsx": ["prisma.ts"] }, { roots: ["client.tsx"], target: "prisma.ts" }),
    )
    expect(chains).toEqual([{ root: "client.tsx", chain: ["client.tsx", "prisma.ts"] }])
  })

  test("encontra cadeia transitiva e informa a cadeia completa", () => {
    const chains = findTargetChains(
      graphFromEdges(
        { "client.tsx": ["lib/a.ts"], "lib/a.ts": ["lib/b.ts"], "lib/b.ts": ["prisma.ts"] },
        { roots: ["client.tsx"], target: "prisma.ts" },
      ),
    )
    expect(chains[0]?.chain).toEqual(["client.tsx", "lib/a.ts", "lib/b.ts", "prisma.ts"])
  })

  test("termina em ciclo e ainda encontra o alvo", () => {
    const chains = findTargetChains(
      graphFromEdges(
        { "client.tsx": ["a.ts"], "a.ts": ["b.ts"], "b.ts": ["a.ts", "prisma.ts"] },
        { roots: ["client.tsx"], target: "prisma.ts" },
      ),
    )
    expect(chains).toHaveLength(1)
    expect(chains[0]?.chain.at(-1)).toBe("prisma.ts")
  })

  test("não atravessa arquivos de fronteira (use server)", () => {
    const chains = findTargetChains(
      graphFromEdges(
        { "client.tsx": ["actions.ts"], "actions.ts": ["prisma.ts"] },
        { roots: ["client.tsx"], boundaries: ["actions.ts"], target: "prisma.ts" },
      ),
    )
    expect(chains).toEqual([])
  })

  test("retorna vazio quando não há caminho até o alvo", () => {
    const chains = findTargetChains(
      graphFromEdges({ "client.tsx": ["lib/utils.ts"] }, { roots: ["client.tsx"], target: "prisma.ts" }),
    )
    expect(chains).toEqual([])
  })

  test("reporta cada raiz que alcança o alvo, mesmo compartilhando nós", () => {
    const chains = findTargetChains(
      graphFromEdges(
        { "one.tsx": ["shared.ts"], "two.tsx": ["shared.ts"], "shared.ts": ["prisma.ts"] },
        { roots: ["one.tsx", "two.tsx"], target: "prisma.ts" },
      ),
    )
    expect(chains.map((item) => item.root)).toEqual(["one.tsx", "two.tsx"])
  })

  test("formata cadeias para a mensagem de falha", () => {
    const text = formatTargetChains([{ root: "client.tsx", chain: ["client.tsx", "prisma.ts"] }])
    expect(text).toBe("client.tsx\n  -> prisma.ts")
  })
})

describe("extractValueSpecifiers", () => {
  test("ignora import type e export type", () => {
    const source = [
      'import type { A } from "@/lib/a"',
      'import { type B } from "@/lib/b"',
      'import { type C, type D } from "@/lib/c"',
      'export type { E } from "@/lib/e"',
    ].join("\n")
    expect(extractValueSpecifiers(source)).toEqual([])
  })

  test("conta imports de valor, mistos, namespace, default e side-effect", () => {
    const source = [
      'import { value, type T } from "@/lib/mixed"',
      'import Default from "@/lib/default"',
      'import * as ns from "@/lib/ns"',
      'import "@/lib/side-effect"',
      'export * from "@/lib/reexport"',
      'export { x } from "@/lib/named-reexport"',
    ].join("\n")
    expect(extractValueSpecifiers(source)).toEqual([
      "@/lib/mixed",
      "@/lib/default",
      "@/lib/ns",
      "@/lib/side-effect",
      "@/lib/reexport",
      "@/lib/named-reexport",
    ])
  })

  test("conta import() dinâmico com literal", () => {
    expect(extractValueSpecifiers('const m = () => import("@/lib/lazy")')).toEqual(["@/lib/lazy"])
  })

  test("ignora imports dentro de comentários", () => {
    const source = [
      '// import { x } from "@/lib/line-comment"',
      '/* import { y } from "@/lib/block-comment" */',
      'import { z } from "@/lib/real"',
    ].join("\n")
    expect(extractValueSpecifiers(source)).toEqual(["@/lib/real"])
  })
})

describe("readFirstDirective", () => {
  test("detecta use client após comentários iniciais", () => {
    expect(readFirstDirective('// cabeçalho\n/* bloco */\n"use client"\nimport x from "y"')).toBe("use client")
  })

  test("detecta use server com aspas simples", () => {
    expect(readFirstDirective("'use server';\nexport async function a() {}")).toBe("use server")
  })

  test("ignora diretiva que não é a primeira instrução", () => {
    expect(readFirstDirective('import x from "y"\n"use client"')).toBeNull()
  })
})

describe("resolveImportSpecifier", () => {
  const files = new Set(["lib/a.ts", "lib/b/index.tsx", "app/page/features/x.ts"])
  const isFile = (file: string) => files.has(file)

  test("resolve alias @/ para extensões e index", () => {
    expect(resolveImportSpecifier("app/page.tsx", "@/lib/a", isFile)).toBe("lib/a.ts")
    expect(resolveImportSpecifier("app/page.tsx", "@/lib/b", isFile)).toBe("lib/b/index.tsx")
  })

  test("resolve caminho relativo a partir do importador", () => {
    expect(resolveImportSpecifier("app/page/features/y.tsx", "./x", isFile)).toBe("app/page/features/x.ts")
    expect(resolveImportSpecifier("app/page/features/y.tsx", "../../../lib/a", isFile)).toBe("lib/a.ts")
  })

  test("ignora pacotes externos e caminhos inexistentes", () => {
    expect(resolveImportSpecifier("app/page.tsx", "react", isFile)).toBeNull()
    expect(resolveImportSpecifier("app/page.tsx", "@/lib/nao-existe", isFile)).toBeNull()
  })
})

describe("arquitetura: módulos de cliente não alcançam o Prisma client", () => {
  test("nenhum arquivo 'use client' importa por valor app/api/infra/data/prisma.ts", () => {
    const graph = createRepoClientBundleGraph(REPO_ROOT, PRISMA_CLIENT_MODULE)
    expect(graph.roots.length).toBeGreaterThan(100)

    const chains = findTargetChains(graph)
    expect(formatTargetChains(chains)).toBe("")
  }, 30_000)
})
