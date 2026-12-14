import { describe, expect, it } from "bun:test";
import { AGE_BANDS } from "@/lib/planSimulator/planSimulator";
import type { ShareDiagnosis, SnapshotPlan } from "@/lib/planSimulator/quote";
import { buildDiagnosisReportModel, diagnosisReportFromSnapshot, servicesLabel, type DiagnosisReportData } from "./diagnosisReportModel";

function plan(chave: string, operadora: string, total: number, hospitalIds: number[] = []): SnapshotPlan {
  return {
    chave,
    operadora,
    logoPath: `/operadoras/${chave}.svg`,
    produto: operadora,
    precos: Object.fromEntries(AGE_BANDS.map((band, index) => [band, 100 + index * 10])),
    plano: `Plano ${operadora}`,
    tabela: "Tabela PME",
    acomodacao: "Apartamento",
    contratacao: "Livre",
    coparticipacao: "Sem coparticipação",
    coparticipacaoTabela: "Completa",
    aceitaMei: true,
    vidasMin: 1,
    vidasMax: 29,
    total,
    regras: [],
    rede: {
      hospitais: [
        ...hospitalIds.map((id) => ({ id, nome: "Hospital Central", bairro: "Centro", cidade: "São Paulo", uf: "SP", siglas: ["H¹", "PS"] })),
        { id: 99, nome: "Hospital do Rio", bairro: null, cidade: "Rio", uf: "RJ", siglas: ["H"] },
      ],
      laboratorios: [],
    },
  };
}

const reduction: DiagnosisReportData = {
  mode: "reduction",
  firstName: "Maria",
  uf: "SP",
  ages: [34, 6],
  currentOperator: "Amil",
  currentAccommodation: "room",
  currentHasCopay: false,
  timeInPlan: "gt2y",
  desiredAccommodation: null,
  hospital: { id: 7, nome: "Hospital Central", bairro: "Centro", cidade: "São Paulo" },
  market: { median: 1200, count: 20, current: 1500, noSave: false },
  plans: [
    { ...plan("porto", "Porto Seguro", 1100, [7]), hasRef: true },
    { ...plan("brad", "Bradesco", 1000), hasRef: false },
  ],
  generatedAt: "2026-12-12T12:00:00.000Z",
};

describe("buildDiagnosisReportModel", () => {
  it("redução: destaca a maior economia e compara com o plano atual", () => {
    const model = buildDiagnosisReportModel(reduction);
    expect(model.hero.title).toBe("Maria, você pode economizar até");
    expect(model.hero.big?.value).toBe(500);
    expect(model.bars[0]).toMatchObject({ current: true, value: 1500, note: "hoje" });
    expect(model.bars[2].note).toBe("−33%");
    expect(model.cards[0].ribbon).toBe("Melhor equilíbrio");
    expect(model.cards[0].savings).toMatchObject({ monthly: 400 });
    expect(model.cards[0].reference).toEqual({ hospitalName: "Hospital Central", inNetwork: true, services: "Internação · Pronto-socorro" });
    expect(model.cards[0].networkInState.map((h) => h.nome)).toEqual(["Hospital Central"]);
    expect(model.cards[0].ageRows.map((row) => row.price)).toEqual([140, 100]); // 34 anos = faixa 34-38
    const texts = model.findings.map((f) => f.text.map((t) => (typeof t === "string" ? t : t.strong)).join(""));
    expect(texts.some((t) => t.includes("25% acima"))).toBe(true);
    expect(texts.some((t) => t.includes("está na rede de 1 das 2 opções"))).toBe(true);
  });

  it("redução sem economia usa o título de bom preço", () => {
    const model = buildDiagnosisReportModel({
      ...reduction,
      market: { median: 1200, count: 20, current: 900, noSave: true },
    });
    expect(model.hero.title).toBe("O seu plano já está com um bom preço");
    expect(model.hero.big).toBeNull();
    expect(model.cards[0].savings).toEqual({ above: 200 });
    expect(model.cardsLead).toContain("Alternativas mais próximas");
  });

  it("novo plano: mostra o menor total e a faixa por pessoa", () => {
    const model = buildDiagnosisReportModel({
      ...reduction,
      mode: "new_plan",
      market: null,
      currentOperator: null,
      desiredAccommodation: "any",
      hospital: null,
    });
    expect(model.hero.big?.value).toBe(1000);
    expect(model.bars.every((bar) => !bar.current)).toBe(true);
    expect(model.facts[2]).toMatchObject({ label: "Acomodação", value: "Tanto faz" });
    expect(model.cards[0].savings).toBeNull();
    expect(model.cards[0].ribbon).toBe("Mais recomendado");
  });

  it("traduz as siglas de atendimento sem repetir", () => {
    expect(servicesLabel(["H", "H¹", "PS*", "LAB"])).toBe("Internação · Pronto-socorro · Laboratório");
  });
});

describe("diagnosisReportFromSnapshot", () => {
  it("devolve os planos na ordem do diagnóstico", () => {
    const diagnosis: ShareDiagnosis = {
      mode: "reduction",
      firstName: "Maria",
      ages: [34],
      currentOperator: "Amil",
      currentAccommodation: "room",
      currentHasCopay: null,
      currentMonthly: 1500,
      timeInPlan: null,
      desiredAccommodation: null,
      hospital: null,
      picks: [
        { chave: "porto", hasRef: false },
        { chave: "brad", hasRef: false },
      ],
      market: { median: 1200, count: 20, current: 1500, noSave: false },
      advisor: null,
    };
    const data = diagnosisReportFromSnapshot({
      uf: "SP",
      geradoEm: "2026-12-12T12:00:00.000Z",
      plans: [plan("brad", "Bradesco", 1000), plan("porto", "Porto Seguro", 1100)],
      diagnosis,
    });
    expect(data.plans.map((p) => p.chave)).toEqual(["porto", "brad"]);
    expect(data.generatedAt).toBe("2026-12-12T12:00:00.000Z");
  });
});
