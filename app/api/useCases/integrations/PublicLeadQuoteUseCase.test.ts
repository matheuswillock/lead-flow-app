import { describe, expect, it } from "bun:test";
import { Output } from "@/lib/output";
import { AGE_BANDS } from "@/lib/planSimulator/planSimulator";
import type { ShareDiagnosis, SnapshotPlan } from "@/lib/planSimulator/quote";
import type { CatalogTableRecord } from "@/app/api/infra/data/repositories/planCatalog/PrismaPlanCatalogReadRepository";
import type { LeadFormQuoteCreateRequest } from "@/app/api/v1/integrations/lead-form/quote/DTO/requestLeadFormQuote";
import { agesToLeadField, PUBLIC_LEAD_QUOTE_MESSAGES, PublicLeadQuoteUseCase } from "./PublicLeadQuoteUseCase";

const TEAM = "11111111-1111-4111-8111-111111111111";
const SDR = "22222222-2222-4222-8222-222222222222";

function record(chave: string, operatorName: string, price: number, planoId: number): CatalogTableRecord {
  return {
    chave,
    estado: "SP",
    cidade: "São Paulo - SP",
    produto: operatorName,
    operatorName,
    operatorLogoPath: `/operadoras/${chave}.svg`,
    planoId,
    plano: `Plano ${operatorName}`,
    tabela: "Tabela",
    acomodacao: "Apartamento",
    contratacao: "Livre",
    coparticipacao: "Sem coparticipação",
    coparticipacaoTabela: "Completa",
    aceitaMei: true,
    remissao: false,
    vidasMin: 1,
    vidasMax: 29,
    precos: Object.fromEntries(AGE_BANDS.map((band) => [band, price])),
    regras: {},
  } as CatalogTableRecord;
}

const TABLES = [record("amil", "Amil", 720, 1), record("brad", "Bradesco", 500, 2), record("sula", "SulAmérica", 950, 3)];
const HOSPITAL = { id: 7, nome: "Hospital Central", bairro: "Centro", cidade: "São Paulo", uf: "SP" };

function snapshotOf(table: CatalogTableRecord, total: number): SnapshotPlan {
  return {
    chave: table.chave,
    operadora: table.operatorName,
    logoPath: table.operatorLogoPath,
    produto: table.produto,
    precos: table.precos,
    plano: table.plano,
    tabela: table.tabela,
    acomodacao: table.acomodacao,
    contratacao: table.contratacao,
    coparticipacao: table.coparticipacao,
    coparticipacaoTabela: table.coparticipacaoTabela,
    aceitaMei: table.aceitaMei,
    vidasMin: table.vidasMin,
    vidasMax: table.vidasMax,
    total,
    regras: [],
    rede: { hospitais: [], laboratorios: [] },
  };
}

type Captured = {
  leadData?: Record<string, unknown>;
  quote?: { scope: unknown; input: { nome: string; leadId: string; state: { sel: string[]; filters: { hospitalIds: number[] } }; diagnosis: ShareDiagnosis } };
};

function setup(
  opts: { enabled?: boolean; leadOutcome?: "created" | "duplicate" | "invalid" | "unresolved"; existingAssignee?: string | null } = {},
) {
  const captured: Captured = {};
  const useCase = new PublicLeadQuoteUseCase({
    settings: { resolve: async () => ({ quoteEnabled: opts.enabled ?? true }) },
    catalog: {
      listTablesByState: async () => TABLES,
      hospitalsByPlanoForState: async () => new Map([[1, new Set([7])]]),
      searchHospitals: async () => [HOSPITAL],
      findProvider: async (id) => (id === 7 ? HOSPITAL : null),
    },
    simulator: {
      // Devolve em ordem diferente da escolha, como o banco faz.
      snapshotPlans: async (chaves) =>
        TABLES.filter((t) => chaves.includes(t.chave))
          .reverse()
          .map((t) => snapshotOf(t, t.precos["29-33"])),
    },
    leads: {
      createPublicLead: async (data, _origin, options) => {
        captured.leadData = data as unknown as Record<string, unknown>;
        const outcome = opts.leadOutcome ?? "created";
        if (outcome === "invalid") return new Output(false, [], ["SDR inválido para o time informado."], null);
        if (outcome === "created") options?.onLeadResolved?.("lead-new", { duplicate: false });
        if (outcome === "duplicate") options?.onLeadResolved?.("lead-existing", { duplicate: true });
        return new Output(true, ["Lead cadastrado com sucesso!"], [], null);
      },
    },
    quotes: {
      createFromPublicForm: async (scope, input) => {
        captured.quote = { scope, input: input as unknown as NonNullable<Captured["quote"]>["input"] };
        return new Output(true, [], [], { quoteId: "q1", token: "tok" });
      },
    },
    advisors: {
      findAdvisor: async () => ({ name: "Ana SDR", whatsapp: "11987654321" }),
      findLeadAssignee: async () => (opts.existingAssignee === undefined ? SDR : opts.existingAssignee),
    },
    // Só "Porto Seguro" está na lista de planos do backoffice.
    healthPlans: { validateAndCanonicalizePlans: async (names) => ({ missing: names.filter((n): n is string => !!n && n !== "Porto Seguro") }) },
  });
  return { useCase, captured };
}

const answers = {
  mode: "reduction" as const,
  uf: "SP",
  ages: [30],
  currentOperator: "Porto Seguro",
  currentAccommodation: "unknown" as const,
  currentHasCopay: false,
  currentMonthlyCents: 100_000,
  timeInPlan: "gt2y" as const,
  desiredAccommodation: null,
  hospitalId: 7,
};

function createRequest(overrides: Partial<LeadFormQuoteCreateRequest> = {}): LeadFormQuoteCreateRequest {
  return {
    teamId: TEAM,
    supabaseId: undefined,
    assignedTo: SDR,
    contact: { name: "Maria Souza", phone: "(11) 98765-4321", email: "maria@email.com", cnpj: undefined },
    answers,
    ...overrides,
  } as LeadFormQuoteCreateRequest;
}

describe("PublicLeadQuoteUseCase", () => {
  it("recusa tudo quando a cotação está desligada no time", async () => {
    const { useCase, captured } = setup({ enabled: false });
    expect((await useCase.simulate(TEAM, answers)).errorMessages).toEqual([PUBLIC_LEAD_QUOTE_MESSAGES.DISABLED]);
    expect((await useCase.searchHospitals(TEAM, "SP", "cen")).errorMessages).toEqual([PUBLIC_LEAD_QUOTE_MESSAGES.DISABLED]);
    expect((await useCase.createLeadWithQuote(createRequest())).errorMessages).toEqual([PUBLIC_LEAD_QUOTE_MESSAGES.DISABLED]);
    expect(captured.leadData).toBeUndefined();
  });

  it("simula na ordem do diagnóstico, com hospital de referência resolvido", async () => {
    const { useCase } = setup();
    const output = await useCase.simulate(TEAM, answers);
    expect(output.isValid).toBe(true);
    const view = output.result as { plans: { chave: string; total: number; hasRef: boolean }[]; hospital: unknown; market: { current: number } };
    expect(view.plans.map((p) => p.chave)).toEqual(["amil", "brad", "sula"]);
    expect(view.plans[0]).toMatchObject({ total: 720, hasRef: true });
    expect(view.hospital).toEqual(HOSPITAL);
    expect(view.market.current).toBe(1000);
  });

  it("cria o lead com os campos do perfil e a cotação do SDR, recalculando no servidor", async () => {
    const { useCase, captured } = setup();
    const output = await useCase.createLeadWithQuote(createRequest());
    expect(output.isValid).toBe(true);
    expect(output.result).toEqual({ token: "tok", leadId: "lead-new" });

    expect(captured.leadData).toMatchObject({
      name: "Maria Souza",
      assignedTo: SDR,
      age: "30:1",
      currentHealthPlan: "Porto Seguro",
      currentValue: 1000,
      referenceHospital: "Hospital Central",
    });
    expect(String(captured.leadData?.notes)).toContain("redução de custo");

    expect(captured.quote?.scope).toEqual({ teamId: TEAM, ownerProfileId: SDR });
    expect(captured.quote?.input.leadId).toBe("lead-new");
    expect(captured.quote?.input.state.sel).toEqual(["amil", "brad", "sula"]);
    // Nem todos cobrem o hospital: o filtro de rede fica vazio para o simulador não abrir sem planos.
    expect(captured.quote?.input.state.filters.hospitalIds).toEqual([]);
    expect(captured.quote?.input.diagnosis).toMatchObject({
      firstName: "Maria",
      currentMonthly: 1000,
      advisor: { name: "Ana SDR", whatsapp: "11987654321" },
      picks: [
        { chave: "amil", hasRef: true },
        { chave: "brad", hasRef: false },
        { chave: "sula", hasRef: false },
      ],
    });
  });

  it("operadora fora da lista de planos não vira plano atual, fica na anotação", async () => {
    const { useCase, captured } = setup();
    const output = await useCase.createLeadWithQuote(createRequest({ answers: { ...answers, currentOperator: "Unimed" } }));
    expect(output.isValid).toBe(true);
    expect(captured.leadData?.currentHealthPlan).toBeUndefined();
    expect(String(captured.leadData?.notes)).toContain("Operadora atual: Unimed");
  });

  it("numa duplicata do mesmo SDR anexa a cotação ao lead existente", async () => {
    const { useCase, captured } = setup({ leadOutcome: "duplicate" });
    const output = await useCase.createLeadWithQuote(createRequest());
    expect(output.isValid).toBe(true);
    expect(captured.quote?.input.leadId).toBe("lead-existing");
  });

  it("numa duplicata de outro SDR (ou sem responsável) não anexa, mas responde igual", async () => {
    for (const existingAssignee of ["33333333-3333-4333-8333-333333333333", null]) {
      const { useCase, captured } = setup({ leadOutcome: "duplicate", existingAssignee });
      const output = await useCase.createLeadWithQuote(createRequest());
      expect(output.isValid).toBe(true);
      expect(output.result).toMatchObject({ token: "tok" });
      expect(captured.quote?.input.leadId).toBeNull();
      expect(captured.quote?.scope).toEqual({ teamId: TEAM, ownerProfileId: SDR });
    }
  });

  it("repassa a recusa do lead (SDR inválido) sem criar cotação", async () => {
    const { useCase, captured } = setup({ leadOutcome: "invalid" });
    const output = await useCase.createLeadWithQuote(createRequest());
    expect(output.errorMessages).toEqual(["SDR inválido para o time informado."]);
    expect(captured.quote).toBeUndefined();
  });

  it("não cria cotação sem lead resolvido", async () => {
    const { useCase, captured } = setup({ leadOutcome: "unresolved" });
    const output = await useCase.createLeadWithQuote(createRequest());
    expect(output.errorMessages).toEqual([PUBLIC_LEAD_QUOTE_MESSAGES.LEAD_NOT_RESOLVED]);
    expect(captured.quote).toBeUndefined();
  });

  it("sem planos para o perfil não cria lead", async () => {
    const { useCase, captured } = setup();
    const output = await useCase.createLeadWithQuote(createRequest({ answers: { ...answers, uf: "RJ" } }));
    expect(output.errorMessages).toEqual([PUBLIC_LEAD_QUOTE_MESSAGES.NO_PLANS]);
    expect(captured.leadData).toBeUndefined();
  });
});

describe("agesToLeadField", () => {
  it("agrupa idades repetidas no formato do CRM", () => {
    expect(agesToLeadField([34, 6, 34])).toBe("6:1,34:2");
  });
});
