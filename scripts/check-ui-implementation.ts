#!/usr/bin/env bun

/**
 * Valida regras objetivas de implementação de UI que antes dependiam de revisão manual.
 *
 * Regras (cada uma nasceu de um achado real da revisão de UX):
 *   font-floor     texto funcional >= 11px (sem `text-[Npx]` ou `fontSize` abaixo disso)
 *   loading-null   `loading.tsx` não pode renderizar `null` (tela em branco no carregamento)
 *   touch-target   primitivos de `components/ui` e `components/reui` com alvo < 44px precisam do par `max-lg:*-11`
 *   stage-hues     cada estágio do pipeline tem cor própria em DESIGN.md (só os 3 de perda repetem)
 *   ui-kit-stages  a paleta de estágios do UI-Kit.html também não repete cor
 *
 * Exceções:
 *   - dívida legada: `legacyExceptions.uiFontFloorAllowlist | uiLoadingNullAllowlist |
 *     uiTouchTargetAllowlist` em .governance/ai-governance.config.json (listas de caminhos,
 *     congeladas em frozen-allowlists.json: só podem encolher);
 *   - decisão de design pontual: comentário `ui-check-ignore: motivo` na linha ou na anterior.
 *
 * Não mede contraste, composição nem renderização: isso segue exigindo `impeccable` e
 * verificação visual com `browser-harness` (veja .governance/ai/automated-enforcement.md).
 *
 * Uso: bun scripts/check-ui-implementation.ts
 */

import { promises as fs } from "node:fs";
import path from "node:path";

export const FONT_FLOOR_PX = 11;
export const IGNORE_MARKER = "ui-check-ignore";

// Estágios que compartilham o vermelho de propósito: mesmo significado (o lead saiu do
// funil), e o rótulo do badge os diferencia.
export const SHARED_HUE_STAGE_GROUPS: string[][] = [["disqualified", "opportunityLost", "operator_denied"]];
const SHARED_HUE_KIT_LABELS: string[][] = [["Desqualificado", "Perdido", "Negado operadora"]];

const SCAN_DIRECTORIES = ["app", "components"];
const IGNORED_DIRECTORIES = new Set(["node_modules", ".next", "dist", "coverage", "test-results", "worktrees"]);
// HTML importado de terceiros: não é código de UI do produto.
const IGNORED_PATH_FRAGMENTS = ["/imported-sources/"];
// Primitivos legados (components/ui) e alvo da migração RE UI (components/reui); os que
// ainda não existem no alvo entram na verificação quando forem instalados.
const TOUCH_PRIMITIVES = [
  "components/ui/button.tsx",
  "components/ui/toggle.tsx",
  "components/ui/input.tsx",
  "components/reui/button.tsx",
  "components/reui/toggle.tsx",
  "components/reui/input.tsx",
];

export type UiRule = "font-floor" | "loading-null" | "touch-target" | "stage-hues" | "ui-kit-stages";

export interface UiViolation {
  rule: UiRule;
  file: string;
  line: number;
  message: string;
}

export interface UiLegacyExceptions {
  uiFontFloorAllowlist?: string[];
  uiLoadingNullAllowlist?: string[];
  uiTouchTargetAllowlist?: string[];
}

function lineOf(content: string, index: number): number {
  let line = 1;
  for (let i = 0; i < index; i += 1) {
    if (content.charCodeAt(i) === 10) line += 1;
  }
  return line;
}

function isIgnoredByMarker(lines: string[], line: number): boolean {
  const current = lines[line - 1] ?? "";
  const previous = lines[line - 2] ?? "";
  return current.includes(IGNORE_MARKER) || previous.includes(IGNORE_MARKER);
}

function isCommentLine(text: string): boolean {
  const trimmed = text.trim();
  return trimmed.startsWith("//") || trimmed.startsWith("*") || trimmed.startsWith("/*");
}

const TAILWIND_ARBITRARY_FONT_REGEX = /text-\[(\d+(?:\.\d+)?)px\]/g;
const STYLE_FONT_SIZE_NUMBER_REGEX = /fontSize\s*:\s*(\d+(?:\.\d+)?)\s*[,}\n]/g;
const STYLE_FONT_SIZE_PX_REGEX = /fontSize\s*:\s*["'](\d+(?:\.\d+)?)px["']/g;

/** Tamanhos de fonte abaixo do piso de 11px em classes Tailwind arbitrárias ou em `style`. */
export function findSubFloorFonts(file: string, content: string): UiViolation[] {
  const lines = content.split("\n");
  const violations: UiViolation[] = [];
  for (const regex of [TAILWIND_ARBITRARY_FONT_REGEX, STYLE_FONT_SIZE_NUMBER_REGEX, STYLE_FONT_SIZE_PX_REGEX]) {
    for (const match of content.matchAll(regex)) {
      const size = Number(match[1]);
      if (!(size < FONT_FLOOR_PX)) continue;
      const line = lineOf(content, match.index);
      if (isCommentLine(lines[line - 1] ?? "") || isIgnoredByMarker(lines, line)) continue;
      violations.push({
        rule: "font-floor",
        file,
        line,
        message: `texto funcional de ${size}px (piso ${FONT_FLOOR_PX}px; use text-xs ou text-[${FONT_FLOOR_PX}px])`,
      });
    }
  }
  return violations.sort((a, b) => a.line - b.line);
}

/** `loading.tsx` que devolve `null` deixa a rota em branco enquanto carrega. */
export function isNullLoading(content: string): boolean {
  const code = content
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:])\/\/.*$/gm, "$1");
  if (!/export\s+default|export\s*\{\s*default/.test(code)) return false;
  return /return\s*\(?\s*null\s*\)?\s*;?/.test(code) || /=>\s*null\b/.test(code) || /return\s*\(?\s*<>\s*<\/>\s*\)?/.test(code);
}

const CLASS_LITERAL_REGEX = /(["'`])((?:\\.|(?!\1)[^\\\n])*)\1/g;

/** Classes de altura/lado de 32–36px sem o par `max-lg:*-11` (alvo mínimo de toque de 44px). */
export function findUnpairedTouchSizes(file: string, content: string): UiViolation[] {
  const lines = content.split("\n");
  const violations: UiViolation[] = [];
  for (const match of content.matchAll(CLASS_LITERAL_REGEX)) {
    const tokens = match[2].split(/\s+/);
    const small = tokens.filter((token) => /^(h|size)-(8|9)$/.test(token));
    if (small.length === 0) continue;
    const hasPair = tokens.some((token) => /^max-lg:(h|size)-1[1-9]!?$/.test(token));
    if (hasPair) continue;
    const line = lineOf(content, match.index);
    if (isCommentLine(lines[line - 1] ?? "") || isIgnoredByMarker(lines, line)) continue;
    violations.push({
      rule: "touch-target",
      file,
      line,
      message: `${small.join(" ")} sem max-lg:${small[0].startsWith("h") ? "h" : "size"}-11 (alvo de toque < 44px)`,
    });
  }
  return violations;
}

/** Estágios cujo hex se repete, ignorando os grupos que compartilham cor de propósito. */
export function findDuplicateHues(
  hueByKey: Record<string, string>,
  allowedGroups: string[][],
): string[][] {
  const byHue = new Map<string, string[]>();
  for (const [key, hex] of Object.entries(hueByKey)) {
    const hue = hex.toLowerCase();
    byHue.set(hue, [...(byHue.get(hue) ?? []), key]);
  }
  return [...byHue.values()].filter((group) => {
    if (group.length < 2) return false;
    return !allowedGroups.some(
      (allowed) => group.length === allowed.length && group.every((key) => allowed.includes(key)),
    );
  });
}

/** Pares `['Rótulo','#hex']` da paleta de estágios do UI-Kit.html. */
export function parseUiKitStages(html: string): Record<string, string> {
  const start = html.indexOf("const stages");
  if (start === -1) return {};
  const end = html.indexOf("];", start);
  const block = html.slice(start, end === -1 ? undefined : end);
  const stages: Record<string, string> = {};
  for (const match of block.matchAll(/\[\s*'([^']+)'\s*,\s*'(#[0-9a-fA-F]{6})'\s*\]/g)) {
    stages[match[1]] = match[2];
  }
  return stages;
}

export function parseLightTokens(designMarkdown: string): Record<string, string> {
  const block = designMarkdown.match(/<!-- TOKENS:LIGHT:START -->([\s\S]*?)<!-- TOKENS:LIGHT:END -->/);
  const json = block?.[1].match(/```json\s*([\s\S]*?)```/);
  if (!json) throw new Error("DESIGN.md sem bloco JSON em TOKENS:LIGHT");
  return JSON.parse(json[1]) as Record<string, string>;
}

function toPosix(value: string): string {
  return value.split(path.sep).join("/");
}

async function walk(directory: string, accept: (name: string) => boolean): Promise<string[]> {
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
      if (IGNORED_DIRECTORIES.has(entry.name)) continue;
      files.push(...(await walk(absolute, accept)));
    } else if (entry.isFile() && accept(entry.name)) {
      files.push(absolute);
    }
  }
  return files;
}

function isProductTsx(relativePath: string): boolean {
  if (!relativePath.endsWith(".tsx")) return false;
  if (/\.(test|spec)\.tsx$/.test(relativePath)) return false;
  return !IGNORED_PATH_FRAGMENTS.some((fragment) => relativePath.includes(fragment));
}

/** Aplica a lista legada: ignora arquivos listados e avisa sobre entradas que já não precisam existir. */
export function applyAllowlist(
  violations: UiViolation[],
  allowlist: string[] = [],
): { remaining: UiViolation[]; stale: string[] } {
  const allowed = new Set(allowlist.map(toPosix));
  const touched = new Set<string>();
  const remaining = violations.filter((violation) => {
    if (!allowed.has(violation.file)) return true;
    touched.add(violation.file);
    return false;
  });
  return { remaining, stale: [...allowed].filter((entry) => !touched.has(entry)) };
}

export interface UiCheckResult {
  violations: UiViolation[];
  warnings: string[];
}

export async function runUiChecks(root: string, exceptions: UiLegacyExceptions): Promise<UiCheckResult> {
  const warnings: string[] = [];
  const read = (relative: string) => fs.readFile(path.join(root, relative), "utf8");

  const productFiles: string[] = [];
  for (const directory of SCAN_DIRECTORIES) {
    for (const absolute of await walk(path.join(root, directory), (name) => name.endsWith(".tsx"))) {
      const relative = toPosix(path.relative(root, absolute));
      if (isProductTsx(relative)) productFiles.push(relative);
    }
  }

  const fontViolations: UiViolation[] = [];
  for (const file of productFiles) {
    fontViolations.push(...findSubFloorFonts(file, await read(file)));
  }

  const loadingViolations: UiViolation[] = [];
  for (const absolute of await walk(path.join(root, "app"), (name) => name === "loading.tsx")) {
    const file = toPosix(path.relative(root, absolute));
    if (isNullLoading(await fs.readFile(absolute, "utf8"))) {
      loadingViolations.push({
        rule: "loading-null",
        file,
        line: 1,
        message: "loading.tsx retorna null: a rota fica em branco enquanto carrega (use Skeleton)",
      });
    }
  }

  const touchViolations: UiViolation[] = [];
  for (const file of TOUCH_PRIMITIVES) {
    const content = await read(file).catch(() => null);
    if (content !== null) touchViolations.push(...findUnpairedTouchSizes(file, content));
  }

  const font = applyAllowlist(fontViolations, exceptions.uiFontFloorAllowlist);
  const loading = applyAllowlist(loadingViolations, exceptions.uiLoadingNullAllowlist);
  const touch = applyAllowlist(touchViolations, exceptions.uiTouchTargetAllowlist);
  for (const [list, stale] of [
    ["uiFontFloorAllowlist", font.stale],
    ["uiLoadingNullAllowlist", loading.stale],
    ["uiTouchTargetAllowlist", touch.stale],
  ] as const) {
    for (const entry of stale) warnings.push(`${list}: "${entry}" já está em conformidade, remova da allowlist`);
  }

  const violations: UiViolation[] = [...font.remaining, ...loading.remaining, ...touch.remaining];

  // Cores dos estágios: lib/lead-status.ts resolve estágio → token, DESIGN.md guarda o hex.
  const { getLeadStatusStageColor, leadStatusLabels } = await import(path.join(root, "lib/lead-status.ts"));
  const tokens = parseLightTokens(await read("DESIGN.md"));
  const stageHex: Record<string, string> = {};
  for (const status of Object.keys(leadStatusLabels)) {
    const token = String(getLeadStatusStageColor(status)).match(/^var\((--stage-[a-z-]+)\)$/)?.[1];
    const hex = token ? tokens[token] : undefined;
    if (!hex) {
      violations.push({ rule: "stage-hues", file: "lib/lead-status.ts", line: 1, message: `estágio ${status} sem token --stage-* em DESIGN.md` });
      continue;
    }
    stageHex[status] = hex;
  }
  for (const group of findDuplicateHues(stageHex, SHARED_HUE_STAGE_GROUPS)) {
    violations.push({
      rule: "stage-hues",
      file: "DESIGN.md",
      line: 1,
      message: `estágios com a mesma cor (${stageHex[group[0]]}): ${group.join(", ")}`,
    });
  }

  const kitStages = parseUiKitStages(await read("UI-Kit.html"));
  if (Object.keys(kitStages).length === 0) {
    violations.push({ rule: "ui-kit-stages", file: "UI-Kit.html", line: 1, message: "paleta `const stages` não encontrada" });
  }
  for (const group of findDuplicateHues(kitStages, SHARED_HUE_KIT_LABELS)) {
    violations.push({
      rule: "ui-kit-stages",
      file: "UI-Kit.html",
      line: 1,
      message: `etapas com a mesma cor (${kitStages[group[0]]}): ${group.join(", ")}`,
    });
  }

  return { violations, warnings };
}

async function loadExceptions(root: string): Promise<UiLegacyExceptions> {
  const raw = await fs.readFile(path.join(root, ".governance", "ai-governance.config.json"), "utf8");
  return (JSON.parse(raw) as { legacyExceptions?: UiLegacyExceptions }).legacyExceptions ?? {};
}

async function main(): Promise<void> {
  const root = process.cwd();
  const { violations, warnings } = await runUiChecks(root, await loadExceptions(root));

  if (warnings.length > 0) {
    console.warn("\n[governance:check-ui] WARNINGS");
    for (const warning of warnings) console.warn(`  - ${warning}`);
  }
  if (violations.length > 0) {
    console.error("\n[governance:check-ui] FAILED");
    for (const violation of violations) {
      console.error(`  - [${violation.rule}] ${violation.file}:${violation.line}  ${violation.message}`);
    }
    console.error(
      `\nCorrija o código, ou, para decisão de design pontual, comente \`${IGNORE_MARKER}: motivo\` na linha. Dívida legada só entra em legacyExceptions com autorização do owner.`,
    );
    process.exit(1);
  }
  console.info("[governance:check-ui] OK");
}

if (import.meta.main) {
  main().catch((error: unknown) => {
    console.error("[governance:check-ui] Fatal error:", error);
    process.exit(1);
  });
}
