import { describe, expect, test } from "bun:test";

import {
  applyAllowlist,
  findDuplicateHues,
  findSubFloorFonts,
  findUnpairedTouchSizes,
  isNullLoading,
  parseUiKitStages,
  runUiChecks,
  SHARED_HUE_STAGE_GROUPS,
} from "./check-ui-implementation";

describe("findSubFloorFonts", () => {
  test("pega tamanhos abaixo de 11px em classes arbitrárias e em style", () => {
    const content = [
      `<span className="text-[10px]">a</span>`,
      `<span className="text-[10.5px] uppercase">b</span>`,
      `<span style={{ fontSize: 9 }}>c</span>`,
      `<span style={{ fontSize: "8px" }}>d</span>`,
    ].join("\n");
    expect(findSubFloorFonts("x.tsx", content).map((v) => v.line)).toEqual([1, 2, 3, 4]);
  });

  test("aceita 11px ou mais, tokens do Tailwind e tamanhos que não são de fonte", () => {
    const content = `<span className="text-[11px] text-xs text-[12px] w-[10px] size-[9px]" style={{ fontSize: 12 }} />`;
    expect(findSubFloorFonts("x.tsx", content)).toEqual([]);
  });

  test("respeita ui-check-ignore na linha ou na anterior e ignora comentários", () => {
    const content = [
      `{/* ui-check-ignore: iniciais em avatar de 20px */}`,
      `<span className="text-[10px]">a</span>`,
      `// text-[9px] em comentário`,
      `<span className="text-[9px]">b</span> {/* ui-check-ignore */}`,
    ].join("\n");
    expect(findSubFloorFonts("x.tsx", content)).toEqual([]);
  });
});

describe("isNullLoading", () => {
  test("detecta loading que devolve null ou fragmento vazio", () => {
    expect(isNullLoading(`export default function Loading() {\n  return null\n}`)).toBe(true);
    expect(isNullLoading(`export default function Loading() { return (null); }`)).toBe(true);
    expect(isNullLoading(`export default () => null`)).toBe(true);
    expect(isNullLoading(`export default function Loading() { return <></> }`)).toBe(true);
  });

  test("aceita skeleton, re-export e null só em comentário", () => {
    expect(isNullLoading(`export default function Loading() { return <Skeleton /> }`)).toBe(false);
    expect(isNullLoading(`export { default } from "../pipeline/loading"`)).toBe(false);
    expect(isNullLoading(`// return null\nexport default function L() { return <div /> }`)).toBe(false);
  });
});

describe("findUnpairedTouchSizes", () => {
  test("exige o par max-lg quando o alvo é menor que 44px", () => {
    expect(findUnpairedTouchSizes("button.tsx", `const a = "h-9 px-4 py-2"`)).toHaveLength(1);
    expect(findUnpairedTouchSizes("button.tsx", `const a = "size-9"`)).toHaveLength(1);
    expect(findUnpairedTouchSizes("button.tsx", `const a = "h-9 max-lg:h-11 px-4"`)).toEqual([]);
    expect(findUnpairedTouchSizes("button.tsx", `const a = "size-9 max-lg:size-11"`)).toEqual([]);
  });

  test("ignora alturas maiores, classes com variante e o marcador ui-check-ignore", () => {
    expect(findUnpairedTouchSizes("x.tsx", `const a = "h-10 lg:h-9 min-h-8"`)).toEqual([]);
    const content = `// ui-check-ignore: variante compacta\nconst a = "h-8 rounded-md"`;
    expect(findUnpairedTouchSizes("x.tsx", content)).toEqual([]);
  });
});

describe("findDuplicateHues", () => {
  test("acha cores repetidas e tolera apenas o grupo de perda", () => {
    const hues = { a: "#111111", b: "#222222", c: "#222222", d: "#c96060", e: "#C96060", f: "#c96060" };
    const groups = findDuplicateHues(hues, [["d", "e", "f"]]);
    expect(groups).toEqual([["b", "c"]]);
  });

  test("um grupo parcial do trio de perda não é tolerado", () => {
    const hues = { disqualified: "#c96060", opportunityLost: "#c96060", other: "#c96060" };
    expect(findDuplicateHues(hues, SHARED_HUE_STAGE_GROUPS)).toHaveLength(1);
  });
});

describe("parseUiKitStages", () => {
  test("lê os pares rótulo/hex da paleta de estágios", () => {
    const html = `const stages = [\n ['Agendado','#a3a8d4'], ['Perdido','#c96060'],\n];\nconst other = [['X','#ffffff']];`;
    expect(parseUiKitStages(html)).toEqual({ Agendado: "#a3a8d4", Perdido: "#c96060" });
  });
});

describe("applyAllowlist", () => {
  test("remove violações de arquivos listados e avisa sobre entradas obsoletas", () => {
    const violations = [
      { rule: "font-floor" as const, file: "a.tsx", line: 1, message: "" },
      { rule: "font-floor" as const, file: "b.tsx", line: 2, message: "" },
    ];
    const { remaining, stale } = applyAllowlist(violations, ["a.tsx", "c.tsx"]);
    expect(remaining.map((v) => v.file)).toEqual(["b.tsx"]);
    expect(stale).toEqual(["c.tsx"]);
  });
});

describe("repositório atual", () => {
  test("passa em todas as regras com as exceções congeladas do config", async () => {
    const config = JSON.parse(await Bun.file(".governance/ai-governance.config.json").text());
    const { violations } = await runUiChecks(process.cwd(), config.legacyExceptions ?? {});
    expect(violations).toEqual([]);
  });
});
