import { afterEach, beforeEach, describe, expect, it, spyOn } from "bun:test";
import { act, cleanup, render } from "@testing-library/react";
import { publicQuoteService } from "../services/PublicQuoteService";
import { PublicQuoteProvider, usePublicQuote, type LeadFormBridge } from "./PublicQuoteContext";
import type { QuoteAnswers, SharedLeadFields } from "./quoteSteps";

type Quote = ReturnType<typeof usePublicQuote>;
type CreateInput = Parameters<typeof publicQuoteService.createLeadWithQuote>[0];

const SDR = "sdr-1";
const ALICE: Partial<QuoteAnswers> = {
  sdrId: SDR,
  name: "Alice Antiga",
  phone: "(11) 91111-1111",
  mode: "new_plan",
  uf: "SP",
  ages: ["34"],
  desiredAccommodation: "any",
};
const BRUNO: SharedLeadFields = { name: "Bruno Novo", phone: "11922222222", responsible: SDR };

let created: CreateInput[] = [];
let answerCreate: (input: CreateInput) => Promise<{ token: string }>;

/** Abre o formulário como uma ligação nova: provider montado do zero, mesmo navegador. */
function openCall(lead: SharedLeadFields = {}, options: { sdrIds?: string[]; customFieldError?: string } = {}) {
  let quote!: Quote;
  const shown = { pendingFields: 0 };
  const form = { ...lead };
  const bridge: LeadFormBridge = {
    read: () => form,
    apply: (patch) => Object.assign(form, patch),
    reset: () => {
      for (const key of Object.keys(form)) delete form[key as keyof SharedLeadFields];
    },
    customFieldsError: () => options.customFieldError ?? null,
    showPendingFields: () => {
      shown.pendingFields += 1;
    },
  };
  function Probe() {
    quote = usePublicQuote();
    return null;
  }
  const view = render(
    <PublicQuoteProvider teamId="team-1" sdrIds={options.sdrIds ?? [SDR]} leadForm={bridge}>
      <Probe />
    </PublicQuoteProvider>,
  );
  return {
    form,
    shown,
    get quote() {
      return quote;
    },
    simulate: () => act(async () => quote.retrySimulation()),
    create: () => act(async () => quote.createLeadWithQuote()),
    close: () => view.unmount(),
  };
}

beforeEach(() => {
  window.localStorage.clear();
  window.scrollTo = () => {};
  window.matchMedia = ((query: string) => ({ matches: true, media: query })) as unknown as typeof window.matchMedia;
  created = [];
  answerCreate = async (input) => ({ token: `tok-${input.contact.name.split(" ")[0]}` });
  spyOn(publicQuoteService, "simulate").mockImplementation(async () => ({ plans: [], market: null, hospital: null }));
  spyOn(publicQuoteService, "createLeadWithQuote").mockImplementation(async (input) => {
    created.push(input);
    return answerCreate(input);
  });
});
afterEach(cleanup);

describe("cotação em ligações seguidas", () => {
  it("depois de criar o lead, a próxima ligação começa vazia", async () => {
    const first = openCall();
    act(() => first.quote.setAnswer(ALICE));
    await first.simulate();
    await first.create();
    expect(first.quote.clientLink).toContain("/cotacao/tok-Alice");
    first.close();

    const second = openCall();
    expect(second.quote.answers.name).toBe("");
    expect(second.quote.answers.phone).toBe("");
  });

  it("editar depois de criar não regrava o cliente já concluído", async () => {
    const first = openCall();
    act(() => first.quote.setAnswer(ALICE));
    await first.simulate();
    await first.create();
    act(() => first.quote.editAnswers());
    act(() => first.quote.setAnswer({ email: "alice@email.com" }));
    first.close();

    expect(openCall().quote.answers.name).toBe("");
  });

  it("cliente digitado no formulário vence o rascunho incompleto de outro cliente", async () => {
    const first = openCall();
    act(() => first.quote.setAnswer(ALICE));
    first.close();

    const second = openCall({ ...BRUNO });
    act(() => second.quote.syncFromLeadForm());
    expect(second.quote.answers).toMatchObject({ name: "Bruno Novo", phone: "(11) 92222-2222", ages: [""], mode: "" });
  });

  it("rascunho do mesmo cliente continua valendo, a partir da primeira pergunta", () => {
    const first = openCall();
    act(() => first.quote.setAnswer({ ...ALICE, name: "Bruno Novo", phone: "(11) 92222-2222" }));
    act(() => first.quote.next());
    act(() => first.quote.next());
    expect(first.quote.stepIndex).toBe(2);
    first.close();

    const second = openCall({ ...BRUNO });
    act(() => second.quote.syncFromLeadForm());
    expect(second.quote.answers).toMatchObject({ name: "Bruno Novo", uf: "SP", ages: ["34"] });
    expect(second.quote.stepIndex).toBe(0);
  });

  it("correção feita na cotação não é desfeita ao trocar de aba", () => {
    const call = openCall({ ...BRUNO });
    act(() => call.quote.syncFromLeadForm());
    act(() => call.quote.setAnswer({ name: "Bruno Corrigido", uf: "SP" }));
    act(() => call.quote.syncFromLeadForm());
    expect(call.quote.answers).toMatchObject({ name: "Bruno Corrigido", uf: "SP" });
  });

  it("nova simulação limpa também o formulário de lead", async () => {
    const call = openCall({ name: "Alice Antiga", phone: "11911111111", responsible: SDR });
    act(() => call.quote.syncFromLeadForm());
    act(() => call.quote.newSimulation());
    act(() => call.quote.syncFromLeadForm());
    expect(call.form.name).toBeUndefined();
    expect(call.quote.answers).toMatchObject({ name: "", phone: "", sdrId: SDR });
  });
});

describe("bloqueios antes de criar", () => {
  it("durante a criação, editar e nova simulação esperam a resposta", async () => {
    let release!: (value: { token: string }) => void;
    answerCreate = () => new Promise((resolve) => (release = resolve));
    const call = openCall();
    act(() => call.quote.setAnswer(ALICE));
    await call.simulate();
    act(() => void call.quote.createLeadWithQuote());
    act(() => call.quote.editAnswers());
    act(() => call.quote.newSimulation());
    expect(call.quote.view).toBe("report");
    expect(call.quote.answers.name).toBe("Alice Antiga");
    await act(async () => release({ token: "tok-Alice" }));
    expect(call.quote.clientLink).toContain("tok-Alice");
  });

  it("campo personalizado pendente leva ao formulário sem chamar a API", async () => {
    const call = openCall({}, { customFieldError: "Origem é obrigatório" });
    act(() => call.quote.setAnswer(ALICE));
    await call.simulate();
    await call.create();
    expect(created).toHaveLength(0);
    expect(call.shown.pendingFields).toBe(1);
  });

  it("rascunho com SDR fora do time volta a perguntar o SDR", () => {
    const first = openCall();
    act(() => first.quote.setAnswer(ALICE));
    first.close();
    expect(openCall({}, { sdrIds: ["sdr-2"] }).quote.answers.sdrId).toBe("");
  });

  it("trocar o estado limpa o hospital do estado anterior", () => {
    const call = openCall();
    act(() => call.quote.setAnswer({ uf: "SP", hospital: { id: 7, nome: "Hospital SP", bairro: null, cidade: null } }));
    act(() => call.quote.setAnswer({ uf: "SP" }));
    expect(call.quote.answers.hospital?.id).toBe(7);
    act(() => call.quote.setAnswer({ uf: "RJ" }));
    expect(call.quote.answers.hospital).toBeNull();
  });

  it("envia o país do telefone que veio do formulário de lead", async () => {
    const call = openCall({ name: "John Smith", phone: "2125550123", phoneCountry: "US", responsible: SDR });
    act(() => call.quote.syncFromLeadForm());
    act(() => call.quote.setAnswer({ mode: "new_plan", uf: "SP", ages: ["34"], desiredAccommodation: "any" }));
    await call.simulate();
    await call.create();
    expect(created[0].contact).toMatchObject({ phone: "2125550123", phoneCountry: "US" });
  });
});
