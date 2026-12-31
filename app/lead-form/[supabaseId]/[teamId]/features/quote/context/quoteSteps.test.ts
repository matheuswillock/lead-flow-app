import { describe, expect, it } from "bun:test";
import {
  EMPTY_ANSWERS,
  firstInvalidStep,
  isDifferentClient,
  leadFormPatch,
  mergeFromLeadForm,
  parseAges,
  toApiAnswers,
  validateStep,
  visibleSteps,
  type QuoteAnswers,
} from "./quoteSteps";

const filled: QuoteAnswers = {
  ...EMPTY_ANSWERS,
  sdrId: "sdr-1",
  name: "Maria Souza",
  phone: "(11) 98765-4321",
  mode: "reduction",
  uf: "SP",
  ages: ["34", "6"],
  currentOperator: "Amil",
  currentAccommodation: "room",
  currentHasCopay: "no",
  currentMonthlyCents: 250_000,
  timeInPlan: "gt2y",
};

describe("visibleSteps", () => {
  it("mostra as etapas de redução ou de novo plano conforme o tipo", () => {
    expect(visibleSteps({ mode: "reduction" })).toContain("currentMonthly");
    expect(visibleSteps({ mode: "reduction" })).not.toContain("desiredAccommodation");
    expect(visibleSteps({ mode: "new_plan" })).toEqual(["sdr", "name", "phone", "email", "cnpj", "mode", "uf", "ages", "desiredAccommodation", "hospital"]);
    expect(visibleSteps({ mode: "" }).at(-1)).toBe("hospital");
  });
});

describe("validateStep", () => {
  it("usa as mensagens do MVP", () => {
    expect(validateStep("sdr", EMPTY_ANSWERS)).toBe("Escolha o SDR responsável.");
    expect(validateStep("phone", { ...EMPTY_ANSWERS, phone: "1199" })).toContain("DDD");
    expect(validateStep("email", { ...EMPTY_ANSWERS, email: "" })).toBeNull();
    expect(validateStep("email", { ...EMPTY_ANSWERS, email: "x@y" })).toContain("e-mail");
    expect(validateStep("cnpj", { ...EMPTY_ANSWERS, cnpj: "12.345" })).toContain("14 números");
    expect(validateStep("ages", { ...EMPTY_ANSWERS, ages: ["30", "abc"] })).toContain("0 a 110");
    expect(validateStep("ages", { ...EMPTY_ANSWERS, ages: Array(31).fill("34") })).toContain("até 30 pessoas");
    expect(validateStep("cnpj", { ...EMPTY_ANSWERS, cnpj: "12.345.678/0001-00" })).toContain("CNPJ");
    expect(validateStep("cnpj", { ...EMPTY_ANSWERS, cnpj: "11.222.333/0001-81" })).toBeNull();
    expect(validateStep("currentMonthly", { ...EMPTY_ANSWERS, currentMonthlyCents: 4000 })).toContain("baixo");
    expect(validateStep("mode", EMPTY_ANSWERS)).toBe("Escolha uma opção.");
  });

  it("acha a primeira etapa obrigatória sem resposta", () => {
    expect(firstInvalidStep(filled)).toBeNull();
    expect(firstInvalidStep({ ...filled, timeInPlan: "" })).toBe("timeInPlan");
  });
});

describe("parseAges e toApiAnswers", () => {
  it("ignora linhas vazias e marca as inválidas", () => {
    expect(parseAges(["30", " ", "200", "7"])).toEqual([30, null, 7]);
  });

  it("monta o corpo da API só com os campos do tipo escolhido", () => {
    expect(toApiAnswers(filled)).toEqual({
      mode: "reduction",
      uf: "SP",
      ages: [34, 6],
      currentOperator: "Amil",
      currentAccommodation: "room",
      currentHasCopay: false,
      currentMonthlyCents: 250_000,
      timeInPlan: "gt2y",
      desiredAccommodation: null,
      hospitalId: null,
    });
    const newPlan = toApiAnswers({ ...filled, mode: "new_plan", desiredAccommodation: "any" });
    expect(newPlan).toMatchObject({ currentOperator: null, currentMonthlyCents: null, desiredAccommodation: "any" });
  });
});

describe("ponte com o formulário de lead", () => {
  it("aproveita o que já foi digitado no formulário sem sobrescrever a cotação", () => {
    const merged = mergeFromLeadForm(
      { ...EMPTY_ANSWERS, name: "Já digitado" },
      { name: "Outro", phone: "11987654321", age: "34:2,6:1", currentHealthPlan: "Bradesco Saúde Top", currentValue: "R$ 1.500,00", responsible: "sdr-9" },
    );
    expect(merged.name).toBe("Já digitado");
    expect(merged.phone).toBe("(11) 98765-4321");
    expect(merged.ages).toEqual(["34", "34", "6"]);
    expect(merged.currentOperator).toBe("Bradesco");
    expect(merged.currentMonthlyCents).toBe(150_000);
    expect(merged.sdrId).toBe("sdr-9");
  });

  it("devolve ao formulário só os campos que lá estão vazios", () => {
    const patch = leadFormPatch(
      { ...filled, hospital: { id: 1, nome: "Hospital Central", bairro: null, cidade: null } },
      { name: "Maria já no formulário" },
    );
    expect(patch.name).toBeUndefined();
    expect(patch.currentHealthPlan).toBeUndefined();
    expect(patch).toMatchObject({
      phone: "(11) 98765-4321",
      responsible: "sdr-1",
      age: "6:1,34:1",
      currentValue: "R$ 2.500,00",
      referenceHospital: "Hospital Central",
    });
  });
});

describe("isDifferentClient", () => {
  it("trata o mesmo número nacional em países diferentes como outro cliente", () => {
    const quote = { ...filled, phone: "2025550123", phoneCountry: "US" };
    expect(isDifferentClient(quote, { phone: "2025550123", phoneCountry: "BR" })).toBe(true);
    expect(isDifferentClient(quote, { phone: "(202) 555-0123", phoneCountry: "US" })).toBe(false);
  });

  it("reconhece o mesmo telefone brasileiro com máscara ou código do país", () => {
    expect(isDifferentClient(filled, { phone: "11987654321" })).toBe(false);
    expect(isDifferentClient(filled, { phone: "+55 11 98765-4321", phoneCountry: "BR" })).toBe(false);
  });
});
