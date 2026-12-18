#!/usr/bin/env bun

/**
 * Verifica a migração shadcn UI → RE UI (docs/design/shadcn-to-reui-migration.md).
 *
 * Regras:
 *   legacy-import   arquivo fora da allowlist importando módulo legado de `@/components/ui/*`
 *   stale-entry     entrada da allowlist apontando para arquivo que não existe
 *   unclassified    módulo em `components/ui/` fora de `legacyUiModules` e de `keptUiModules`
 *   touched-legacy  arquivo da allowlist alterado na branch (diff contra a base): migre e remova
 *
 * Configuração em .governance/ai-governance.config.json:
 *   reuiMigration.legacyUiModules             módulo → alvo RE UI (mostrado na mensagem)
 *   reuiMigration.keptUiModules               módulos que nunca migram (Smooth UI, animate-ui, próprios)
 *   legacyExceptions.uiShadcnLegacyAllowlist  arquivos legados (congelada: só encolhe)
 *
 * Base da regra de toque: `REUI_MIGRATION_BASE_REF`. Fora do CI o padrão é `origin/develop`
 * e base indisponível só avisa; no CI sem a variável a regra não roda (develop/main) e com a
 * variável a base indisponível reprova.
 *
 * Exceção pontual: comentário `reui-migration-ignore: motivo` na linha do import ou na anterior.
 *
 * Uso: bun scripts/check-reui-migration.ts [--baseline]
 */

import { execFileSync } from "node:child_process";
import { promises as fs } from "node:fs";
import path from "node:path";

export const IGNORE_MARKER = "reui-migration-ignore";
export const DEFAULT_BASE_REF = "origin/develop";

const SCAN_DIRECTORIES = ["app", "components", "hooks", "lib"];
const LEGACY_UI_DIRECTORY = "components/ui/";
const IGNORED_DIRECTORIES = new Set(["node_modules", ".next", "dist", "coverage", "test-results", "worktrees"]);
const SOURCE_EXTENSIONS = /\.(ts|tsx)$/;
const TEST_FILE = /\.(test|spec)\.(ts|tsx)$/;
const UI_IMPORT_REGEX = /(?:from\s*|import\s*\(\s*|import\s+)["']@\/components\/ui\/([^"']+)["']/g;

export type ReuiRule = "legacy-import" | "stale-entry" | "unclassified" | "touched-legacy";

export interface ReuiViolation {
  rule: ReuiRule;
  file: string;
  line: number;
  message: string;
}

export interface ReuiMigrationConfig {
  legacyUiModules: Record<string, string>;
  keptUiModules: string[];
  allowlist: string[];
}

export interface LegacyUiImport {
  module: string;
  line: number;
}

/** `button.tsx`, `smoothui/animated-stepper/index.tsx` → `button`, `smoothui/animated-stepper`. */
export function toUiModule(specifier: string): string {
  return specifier.replace(/\.(tsx|ts)$/, "").replace(/\/index$/, "");
}

function isCommentLine(text: string): boolean {
  const trimmed = text.trim();
  return trimmed.startsWith("//") || trimmed.startsWith("*") || trimmed.startsWith("/*");
}

function isIgnoredByMarker(lines: string[], line: number): boolean {
  return [lines[line - 1], lines[line - 2]].some((text) => text?.includes(IGNORE_MARKER));
}

/** Imports, re-exports e imports dinâmicos de módulos legados de `@/components/ui`. */
export function findLegacyUiImports(content: string, legacyModules: ReadonlySet<string>): LegacyUiImport[] {
  const lines = content.split("\n");
  const found: LegacyUiImport[] = [];
  for (const match of content.matchAll(UI_IMPORT_REGEX)) {
    const uiModule = toUiModule(match[1]);
    if (!legacyModules.has(uiModule)) continue;
    const line = content.slice(0, match.index).split("\n").length;
    if (isCommentLine(lines[line - 1] ?? "") || isIgnoredByMarker(lines, line)) continue;
    found.push({ module: uiModule, line });
  }
  return found;
}

/** Módulos presentes em `components/ui/` que ninguém classificou como legado ou mantido. */
export function findUnclassifiedUiModules(uiFiles: string[], config: ReuiMigrationConfig): string[] {
  const classified = new Set([...Object.keys(config.legacyUiModules), ...config.keptUiModules]);
  const modules = uiFiles
    .filter((file) => !TEST_FILE.test(file))
    .map((file) => toUiModule(file.slice(LEGACY_UI_DIRECTORY.length)));
  return [...new Set(modules)].filter((uiModule) => !classified.has(uiModule)).sort();
}

/** Arquivos legados que a branch alterou: precisam migrar e sair da allowlist no mesmo PR. */
export function findTouchedLegacyFiles(changedFiles: string[], allowlist: string[]): string[] {
  const allowed = new Set(allowlist);
  return changedFiles.filter((file) => allowed.has(file)).sort();
}

export type GitRunner = (args: string[]) => string;

export type ChangedFilesResult =
  | { status: "ok"; files: string[] }
  | { status: "skipped"; reason: string }
  | { status: "unavailable"; reason: string };

/** Arquivos adicionados, modificados ou renomeados desde o merge-base com a base (inclui a árvore de trabalho). */
export function resolveChangedFiles(git: GitRunner, baseRef: string | null): ChangedFilesResult {
  if (baseRef === null) return { status: "skipped", reason: "REUI_MIGRATION_BASE_REF ausente no CI" };
  let mergeBase: string;
  try {
    mergeBase = git(["merge-base", baseRef, "HEAD"]).trim();
  } catch {
    return { status: "unavailable", reason: `base ${baseRef} indisponível (faça fetch da base)` };
  }
  const output = git(["diff", "--name-only", "--diff-filter=AMR", mergeBase]);
  return { status: "ok", files: output.split("\n").map((file) => file.trim()).filter(Boolean) };
}

export function resolveBaseRef(env: Record<string, string | undefined>): string | null {
  if (env.REUI_MIGRATION_BASE_REF) return env.REUI_MIGRATION_BASE_REF;
  return env.CI === "true" ? null : DEFAULT_BASE_REF;
}

function toPosix(value: string): string {
  return value.split(path.sep).join("/");
}

async function walk(directory: string): Promise<string[]> {
  let entries;
  try {
    entries = await fs.readdir(directory, { withFileTypes: true });
  } catch {
    return [];
  }
  const files: string[] = [];
  for (const entry of entries) {
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      if (!IGNORED_DIRECTORIES.has(entry.name)) files.push(...(await walk(absolute)));
    } else if (entry.isFile() && SOURCE_EXTENSIONS.test(entry.name)) {
      files.push(absolute);
    }
  }
  return files;
}

async function listSourceFiles(root: string): Promise<string[]> {
  const files: string[] = [];
  for (const directory of SCAN_DIRECTORIES) {
    for (const absolute of await walk(path.join(root, directory))) files.push(toPosix(path.relative(root, absolute)));
  }
  return files.sort();
}

/** Arquivos fora de `components/ui/` com import legado, e o que cada um importa. */
export async function scanLegacyConsumers(
  root: string,
  config: ReuiMigrationConfig,
): Promise<Map<string, LegacyUiImport[]>> {
  const legacyModules = new Set(Object.keys(config.legacyUiModules));
  const consumers = new Map<string, LegacyUiImport[]>();
  for (const file of await listSourceFiles(root)) {
    if (file.startsWith(LEGACY_UI_DIRECTORY)) continue;
    const imports = findLegacyUiImports(await fs.readFile(path.join(root, file), "utf8"), legacyModules);
    if (imports.length > 0) consumers.set(file, imports);
  }
  return consumers;
}

export interface ReuiCheckResult {
  violations: ReuiViolation[];
  warnings: string[];
}

export async function runReuiMigrationCheck(
  root: string,
  config: ReuiMigrationConfig,
  changedFiles: ChangedFilesResult,
): Promise<ReuiCheckResult> {
  const violations: ReuiViolation[] = [];
  const warnings: string[] = [];
  const allowed = new Set(config.allowlist);
  const consumers = await scanLegacyConsumers(root, config);

  for (const [file, imports] of consumers) {
    if (allowed.has(file)) continue;
    for (const { module: uiModule, line } of imports) {
      violations.push({
        rule: "legacy-import",
        file,
        line,
        message: `importa @/components/ui/${uiModule} (legado) → use ${config.legacyUiModules[uiModule]}`,
      });
    }
  }

  for (const entry of config.allowlist) {
    const exists = await fs.stat(path.join(root, entry)).then(() => true, () => false);
    if (!exists) {
      violations.push({ rule: "stale-entry", file: entry, line: 1, message: "arquivo não existe: remova da uiShadcnLegacyAllowlist" });
    } else if (!consumers.has(entry)) {
      warnings.push(`uiShadcnLegacyAllowlist: "${entry}" já não importa legado, remova da allowlist`);
    }
  }

  const uiFiles = (await listSourceFiles(root)).filter((file) => file.startsWith(LEGACY_UI_DIRECTORY));
  for (const uiModule of findUnclassifiedUiModules(uiFiles, config)) {
    violations.push({
      rule: "unclassified",
      file: `${LEGACY_UI_DIRECTORY}${uiModule}`,
      line: 1,
      message: "módulo novo em components/ui: instale em components/reui ou classifique em reuiMigration",
    });
  }

  if (changedFiles.status === "ok") {
    for (const file of findTouchedLegacyFiles(changedFiles.files, config.allowlist)) {
      violations.push({
        rule: "touched-legacy",
        file,
        line: 1,
        message: "arquivo legado alterado nesta branch: migre para RE UI e remova da uiShadcnLegacyAllowlist",
      });
    }
  } else {
    warnings.push(`regra de toque não executada: ${changedFiles.reason}`);
  }

  return { violations, warnings };
}

interface GovernanceConfigFile {
  reuiMigration?: { legacyUiModules?: Record<string, string>; keptUiModules?: string[] };
  legacyExceptions?: { uiShadcnLegacyAllowlist?: string[] };
}

export async function loadReuiMigrationConfig(root: string): Promise<ReuiMigrationConfig> {
  const raw = await fs.readFile(path.join(root, ".governance", "ai-governance.config.json"), "utf8");
  const parsed = JSON.parse(raw) as GovernanceConfigFile;
  if (!parsed.reuiMigration?.legacyUiModules) throw new Error("config sem reuiMigration.legacyUiModules");
  return {
    legacyUiModules: parsed.reuiMigration.legacyUiModules,
    keptUiModules: parsed.reuiMigration.keptUiModules ?? [],
    allowlist: (parsed.legacyExceptions?.uiShadcnLegacyAllowlist ?? []).map(toPosix),
  };
}

function runGit(args: string[]): string {
  return execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
}

async function main(): Promise<void> {
  const root = process.cwd();
  const config = await loadReuiMigrationConfig(root);

  if (process.argv.includes("--baseline")) {
    console.info(JSON.stringify([...(await scanLegacyConsumers(root, config)).keys()], null, 2));
    return;
  }

  const baseRef = resolveBaseRef(process.env);
  const changedFiles = resolveChangedFiles(runGit, baseRef);
  const { violations, warnings } = await runReuiMigrationCheck(root, config, changedFiles);

  if (warnings.length > 0) {
    console.warn("\n[governance:check-reui-migration] WARNINGS");
    for (const warning of warnings) console.warn(`  - ${warning}`);
  }
  const unavailableInCi = changedFiles.status === "unavailable" && process.env.CI === "true";
  if (violations.length > 0 || unavailableInCi) {
    console.error("\n[governance:check-reui-migration] FAILED");
    for (const violation of violations) {
      console.error(`  - [${violation.rule}] ${violation.file}:${violation.line}  ${violation.message}`);
    }
    if (unavailableInCi) console.error(`  - [touched-legacy] ${changedFiles.reason}`);
    console.error(
      `\nGuia: docs/design/shadcn-to-reui-migration.md. Exceção pontual: \`${IGNORE_MARKER}: motivo\` na linha do import. A allowlist só encolhe.`,
    );
    process.exit(1);
  }
  console.info(`[governance:check-reui-migration] OK (${config.allowlist.length} arquivos legados restantes)`);
}

if (import.meta.main) {
  main().catch((error: unknown) => {
    console.error("[governance:check-reui-migration] Fatal error:", error);
    process.exit(1);
  });
}
