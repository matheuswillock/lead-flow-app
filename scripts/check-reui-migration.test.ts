import { describe, expect, test } from "bun:test";

import {
  DEFAULT_BASE_REF,
  findLegacyUiImports,
  findTouchedLegacyFiles,
  findUnclassifiedUiModules,
  loadReuiMigrationConfig,
  resolveBaseRef,
  resolveChangedFiles,
  runReuiMigrationCheck,
  toUiModule,
  type ReuiMigrationConfig,
} from "./check-reui-migration";

const legacy = new Set(["button", "table", "card"]);

describe("findLegacyUiImports", () => {
  test("pega import, re-export e import dinâmico de módulos legados", () => {
    const content = [
      `import { Button } from "@/components/ui/button";`,
      `export { Table } from '@/components/ui/table'`,
      `const Card = await import("@/components/ui/card");`,
    ].join("\n");
    expect(findLegacyUiImports(content, legacy)).toEqual([
      { module: "button", line: 1 },
      { module: "table", line: 2 },
      { module: "card", line: 3 },
    ]);
  });

  test("ignora módulos mantidos, RE UI, comentários e o marcador de exceção", () => {
    const content = [
      `import { Avatar } from "@/components/ui/avatar";`,
      `import { Button } from "@/components/reui/button";`,
      `// import { Table } from "@/components/ui/table";`,
      `// reui-migration-ignore: hotfix de produção`,
      `import { Card } from "@/components/ui/card";`,
    ].join("\n");
    expect(findLegacyUiImports(content, legacy)).toEqual([]);
  });
});

describe("toUiModule", () => {
  test("normaliza extensão e index", () => {
    expect(toUiModule("button.tsx")).toBe("button");
    expect(toUiModule("smoothui/animated-stepper/index.tsx")).toBe("smoothui/animated-stepper");
    expect(toUiModule("smoothui/animated-stepper")).toBe("smoothui/animated-stepper");
  });
});

describe("findUnclassifiedUiModules", () => {
  const config: ReuiMigrationConfig = { legacyUiModules: { button: "x" }, keptUiModules: ["avatar"], allowlist: [] };

  test("aponta módulo novo em components/ui e ignora arquivos de teste", () => {
    const files = ["components/ui/button.tsx", "components/ui/avatar.tsx", "components/ui/foo.tsx", "components/ui/button.test.ts"];
    expect(findUnclassifiedUiModules(files, config)).toEqual(["foo"]);
  });
});

describe("findTouchedLegacyFiles", () => {
  test("devolve só os arquivos da allowlist que a branch alterou", () => {
    expect(findTouchedLegacyFiles(["a.tsx", "b.tsx", "c.tsx"], ["c.tsx", "a.tsx", "z.tsx"])).toEqual(["a.tsx", "c.tsx"]);
  });
});

describe("resolveBaseRef", () => {
  test("usa a variável, cai em origin/develop fora do CI e pula no CI sem variável", () => {
    expect(resolveBaseRef({ REUI_MIGRATION_BASE_REF: "origin/main" })).toBe("origin/main");
    expect(resolveBaseRef({})).toBe(DEFAULT_BASE_REF);
    expect(resolveBaseRef({ CI: "true" })).toBeNull();
  });
});

describe("resolveChangedFiles", () => {
  test("lista os arquivos do diff a partir do merge-base", () => {
    const calls: string[][] = [];
    const git = (args: string[]) => {
      calls.push(args);
      return args[0] === "merge-base" ? "abc123\n" : "app/a.tsx\n\napp/b.tsx\n";
    };
    expect(resolveChangedFiles(git, "origin/develop")).toEqual({ status: "ok", files: ["app/a.tsx", "app/b.tsx"] });
    expect(calls[1]).toEqual(["diff", "--name-only", "--diff-filter=AMR", "abc123"]);
  });

  test("informa base indisponível e pula sem base", () => {
    const failing = () => {
      throw new Error("unknown revision");
    };
    expect(resolveChangedFiles(failing, "origin/develop").status).toBe("unavailable");
    expect(resolveChangedFiles(failing, null).status).toBe("skipped");
  });
});

describe("repositório atual", () => {
  test("passa com a allowlist congelada do config e sem diff", async () => {
    const config = await loadReuiMigrationConfig(process.cwd());
    const { violations } = await runReuiMigrationCheck(process.cwd(), config, { status: "ok", files: [] });
    expect(violations).toEqual([]);
  });

  test("reprova arquivo legado tocado na branch", async () => {
    const config = await loadReuiMigrationConfig(process.cwd());
    const touched = config.allowlist[0];
    const { violations } = await runReuiMigrationCheck(process.cwd(), config, { status: "ok", files: [touched] });
    expect(violations).toEqual([expect.objectContaining({ rule: "touched-legacy", file: touched })]);
  });

  test("todo módulo legado aparece no paralelo documentado", async () => {
    const config = await loadReuiMigrationConfig(process.cwd());
    const guide = await Bun.file("docs/design/shadcn-to-reui-migration.md").text();
    const missing = [...Object.keys(config.legacyUiModules), ...config.keptUiModules].filter(
      (module) => !guide.includes(`\`${module}\``),
    );
    expect(missing).toEqual([]);
  });
});
