import { describe, expect, test } from "bun:test";

import { EXTRA_SCAN_FILES, scanContent } from "./lint-pt-br";

const words = (content: string, file = "components/Example.tsx") =>
  scanContent(file, content).map((finding) => `${finding.word}->${finding.suggestion}`);

describe("lint-pt-br", () => {
  test("pega rótulo de uma palavra só em propriedade de exibição", () => {
    expect(words(`const item = { title: "Calendario", url: "/x" };`)).toEqual(["Calendario->Calendário"]);
    expect(words(`<Tab label="Cotacao" />`)).toEqual(["Cotacao->Cotação"]);
  });

  test("pega as palavras de estágio e de métrica que escapavam do dicionário", () => {
    expect(words(`<span>Taxa de Conversao</span>`)).toEqual(["Conversao->Conversão"]);
    expect(words(`const label = "Negocio fechado e Negociacao";`)).toEqual([
      "Negocio->Negócio",
      "Negociacao->Negociação",
    ]);
    expect(words(`<button aria-label="Ver detalhes do calculo" />`)).toEqual(["calculo->cálculo"]);
  });

  test("aceita texto acentuado", () => {
    expect(words(`const item = { title: "Calendário" }; <span>Taxa de Conversão</span>`)).toEqual([]);
  });

  test("não trata identificadores e chaves técnicas como texto de interface", () => {
    expect(words(`<Tab value="revisao" dataKey="conversoes" id="calculo" />`)).toEqual([]);
    expect(words(`const key = "negociacao";`)).toEqual([]);
  });

  test("cobre os arquivos .ts que concentram rótulos exibidos ao usuário", () => {
    expect(EXTRA_SCAN_FILES).toContain("lib/lead-status.ts");
    expect(EXTRA_SCAN_FILES).toContain("app/[supabaseId]/docs/features/services/docsManualData.ts");
  });
});

describe("lint-pt-br — falsos positivos conhecidos", () => {
  test("ignora endereços de e-mail de exemplo em placeholder", () => {
    expect(words(`<Input placeholder="usuario@exemplo.com" /> <Input placeholder="voce@empresa.com.br" />`)).toEqual([]);
  });

  test("não exige hífen em 'Email' como rótulo curto (estilo, não acentuação)", () => {
    expect(words(`const col = { key: "email", label: "Email" };`)).toEqual([]);
  });

  test("em arquivos de rótulos, ids e chaves não são texto de interface", () => {
    const content = `const chapters = [{ id: "integracoes", title: "Integracoes" }];`;
    const findings = scanContent("lib/x.ts", content, { everyLiteralIsUiText: true });
    expect(findings.map((finding) => finding.word)).toEqual(["Integracoes"]);
  });

  test("respeita o marcador lint-pt-br-ignore na linha ou na anterior", () => {
    const sameLine = `const t = "campos: name, email e phone"; // lint-pt-br-ignore`;
    expect(words(sameLine)).toEqual([]);
    const previousLine = `// lint-pt-br-ignore\nconst t = "Nao use";`;
    expect(words(previousLine)).toEqual([]);
    expect(words(`const t = "Nao use";`)).toEqual(["Nao->Não"]);
  });
});
