import { type Dirent, readdirSync, readFileSync, statSync } from "node:fs"
import { join, posix } from "node:path"

/**
 * Grafo de imports de VALOR usado para garantir que nenhum módulo de cliente
 * ("use client") alcance código de servidor como o Prisma client.
 * Imports de tipo (`import type`, `export type`, chaves só com `type X`) são
 * ignorados, pois são apagados na compilação e não entram no bundle.
 */

export type ClientBundleGraph = {
  readonly roots: readonly string[]
  readonly target: string
  readonly importsOf: (file: string) => readonly string[]
  readonly isBoundary: (file: string) => boolean
}

export type TargetChain = {
  readonly root: string
  readonly chain: readonly string[]
}

/**
 * Para cada raiz, devolve a menor cadeia de imports até `target`.
 * Raízes sem caminho até o alvo não aparecem. Arquivos de fronteira
 * (`isBoundary`) são alcançados, mas não têm imports expandidos.
 * Nós de uma exploração completa sem alvo são memorizados como "limpos".
 */
export function findTargetChains(graph: ClientBundleGraph): TargetChain[] {
  const importsCache = new Map<string, readonly string[]>()
  const importsOf = (file: string): readonly string[] => {
    const cached = importsCache.get(file)
    if (cached) return cached
    const computed = graph.importsOf(file)
    importsCache.set(file, computed)
    return computed
  }

  const cleanNodes = new Set<string>()
  const chains: TargetChain[] = []

  for (const root of graph.roots) {
    if (cleanNodes.has(root)) continue
    const chain = shortestChainFrom(root, graph.target, importsOf, graph.isBoundary, cleanNodes)
    if (chain) chains.push({ root, chain })
  }

  return chains
}

function shortestChainFrom(
  root: string,
  target: string,
  importsOf: (file: string) => readonly string[],
  isBoundary: (file: string) => boolean,
  cleanNodes: Set<string>,
): string[] | null {
  if (root === target) return [root]

  const parent = new Map<string, string | null>([[root, null]])
  const queue: string[] = [root]

  for (let head = 0; head < queue.length; head++) {
    const current = queue[head]
    if (isBoundary(current) && current !== root) continue

    for (const next of importsOf(current)) {
      if (parent.has(next) || cleanNodes.has(next)) continue
      parent.set(next, current)
      if (next === target) return rebuildChain(next, parent)
      queue.push(next)
    }
  }

  // Exploração completa sem alvo: todo nó alcançado também não alcança o alvo.
  for (const visited of parent.keys()) cleanNodes.add(visited)
  return null
}

function rebuildChain(end: string, parent: Map<string, string | null>): string[] {
  const chain: string[] = []
  let node: string | null | undefined = end
  while (node !== null && node !== undefined) {
    chain.unshift(node)
    node = parent.get(node)
  }
  return chain
}

export function formatTargetChains(chains: readonly TargetChain[]): string {
  return chains.map(({ chain }) => chain.join("\n  -> ")).join("\n\n")
}

// ---------------------------------------------------------------------------
// Extração de imports de valor a partir do código-fonte
// ---------------------------------------------------------------------------

export type DirectiveName = "use client" | "use server"

export function readFirstDirective(source: string): DirectiveName | null {
  const withoutLeadingTrivia = stripLeadingTrivia(source)
  const match = /^(["'])(use client|use server)\1\s*;?/.exec(withoutLeadingTrivia)
  return match ? (match[2] as DirectiveName) : null
}

function stripLeadingTrivia(source: string): string {
  let rest = source
  for (;;) {
    const trimmed = rest.replace(/^\s+/, "")
    if (trimmed.startsWith("//")) {
      const newline = trimmed.indexOf("\n")
      rest = newline === -1 ? "" : trimmed.slice(newline + 1)
      continue
    }
    if (trimmed.startsWith("/*")) {
      const end = trimmed.indexOf("*/")
      rest = end === -1 ? "" : trimmed.slice(end + 2)
      continue
    }
    return trimmed
  }
}

function stripComments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/(^|[^:"'`\\])\/\/[^\n]*/g, "$1")
}

const STATIC_IMPORT = /\bimport\s+(type\s+)?([^'"`;]*?)\s*from\s*["']([^"']+)["']/g
const SIDE_EFFECT_IMPORT = /\bimport\s*["']([^"']+)["']/g
const RE_EXPORT = /\bexport\s+(type\s+)?(\*(?:\s+as\s+\w+)?|\{[^}]*\})\s*from\s*["']([^"']+)["']/g
const DYNAMIC_IMPORT = /\bimport\s*\(\s*["']([^"']+)["']\s*\)/g

/** Especificadores importados por valor (sem `import type`, `export type` ou só-tipos). */
export function extractValueSpecifiers(source: string): string[] {
  const code = stripComments(source)
  const specifiers: string[] = []

  for (const match of code.matchAll(STATIC_IMPORT)) {
    const [, typeOnly, clause, specifier] = match
    if (typeOnly || !isValueClause(clause)) continue
    specifiers.push(specifier)
  }

  for (const match of code.matchAll(SIDE_EFFECT_IMPORT)) {
    specifiers.push(match[1])
  }

  for (const match of code.matchAll(RE_EXPORT)) {
    const [, typeOnly, clause, specifier] = match
    if (typeOnly || !isValueClause(clause)) continue
    specifiers.push(specifier)
  }

  for (const match of code.matchAll(DYNAMIC_IMPORT)) {
    specifiers.push(match[1])
  }

  return specifiers
}

function isValueClause(clause: string): boolean {
  const namedMatch = /\{([^}]*)\}/.exec(clause)
  const withoutNamed = clause.replace(/\{[^}]*\}/, "").replace(/,/g, "").trim()
  if (withoutNamed.length > 0) return true
  if (!namedMatch) return true

  const items = namedMatch[1]
    .split(",")
    .map((item) => item.trim())
    .filter((item) => item.length > 0)
  if (items.length === 0) return true
  return items.some((item) => !/^type\s+/.test(item))
}

/**
 * Resolve um especificador relativo ou `@/` para um arquivo do repositório
 * (caminho POSIX relativo à raiz). Pacotes externos retornam null.
 */
export function resolveImportSpecifier(
  importerFile: string,
  specifier: string,
  isFile: (repoRelativePath: string) => boolean,
): string | null {
  let base: string
  if (specifier.startsWith("@/")) {
    base = specifier.slice(2)
  } else if (specifier.startsWith("./") || specifier.startsWith("../")) {
    base = posix.normalize(posix.join(posix.dirname(importerFile), specifier))
  } else {
    return null
  }

  const candidates = [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`, `${base}/index.tsx`]
  return candidates.find((candidate) => isFile(candidate)) ?? null
}

// ---------------------------------------------------------------------------
// Adaptador de sistema de arquivos (usado pelo teste de arquitetura)
// ---------------------------------------------------------------------------

const SOURCE_DIRS = ["app", "components", "hooks", "lib"] as const

export function createRepoClientBundleGraph(repoRoot: string, target: string): ClientBundleGraph {
  const sourceFiles = listSourceFiles(repoRoot)
  const sourceCache = new Map<string, string>()
  const readSource = (file: string): string => {
    const cached = sourceCache.get(file)
    if (cached !== undefined) return cached
    const source = readFileSync(join(repoRoot, file), "utf8")
    sourceCache.set(file, source)
    return source
  }
  const isFile = (file: string): boolean => {
    try {
      return statSync(join(repoRoot, file)).isFile()
    } catch {
      return false
    }
  }

  const roots = sourceFiles.filter((file) => readFirstDirective(readSource(file)) === "use client")

  return {
    roots,
    target,
    isBoundary: (file) => readFirstDirective(readSource(file)) === "use server",
    importsOf: (file) => {
      const resolved = extractValueSpecifiers(readSource(file))
        .map((specifier) => resolveImportSpecifier(file, specifier, isFile))
        .filter((path): path is string => path !== null)
      return [...new Set(resolved)]
    },
  }
}

/**
 * Lista os .ts/.tsx de SOURCE_DIRS lendo o disco (funciona sem .git, p. ex. no
 * container de testes). Caminhos são POSIX relativos à raiz, em ordem alfabética.
 */
export function listSourceFiles(repoRoot: string): string[] {
  const files: string[] = []
  for (const dir of SOURCE_DIRS) collectSourceFiles(repoRoot, dir, files)
  return files.sort()
}

function collectSourceFiles(repoRoot: string, relativeDir: string, files: string[]): void {
  let entries: Dirent[]
  try {
    entries = readdirSync(join(repoRoot, relativeDir), { withFileTypes: true })
  } catch (error) {
    if (isNotFoundError(error)) return
    throw error
  }

  for (const entry of entries) {
    if (entry.name === "node_modules" || entry.name.startsWith(".")) continue
    const relativePath = posix.join(relativeDir, entry.name)
    if (entry.isDirectory()) {
      collectSourceFiles(repoRoot, relativePath, files)
    } else if (entry.isFile() && /\.(ts|tsx)$/.test(entry.name) && !entry.name.endsWith(".d.ts")) {
      files.push(relativePath)
    }
  }
}

function isNotFoundError(error: unknown): boolean {
  return error instanceof Error && "code" in error && error.code === "ENOENT"
}
