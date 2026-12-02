import { afterEach, beforeEach, describe, expect, it, mock } from "bun:test";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { EMPTY_FILTERS } from "@/lib/planSimulator/planSimulator";

/**
 * Conta em somente leitura: o simulador só consulta cotações já salvas.
 * O servidor recusa POST/PATCH/DELETE; a tela não pode nem tentar `/simulate` nem o autosave.
 */

let mockReadOnly = false;

mock.module("@/app/context/TeamContext", () => ({
  useTeamContext: () => ({ activeTeamId: "team-1", activeFunctions: [] }),
  useOptionalTeamContext: () => ({ accountAccessDecision: { state: mockReadOnly ? "read_only" : "full" } }),
}));

mock.module("@/app/context/UserContext", () => ({
  useUserContext: () => ({ user: { supabaseId: "user-1", role: "manager" } }),
}));

const { PlanSimulatorProvider, usePlanSimulatorContext } = await import("./PlanSimulatorContext");
const { QuoteResults } = await import("../components/QuoteResults");

import type { IPlanSimulatorService } from "../services/IPlanSimulatorService";
import type { PlanSimulatorHookValue } from "./PlanSimulatorHook";

const savedState = { lives: [2, 0, 0, 0, 0, 0, 0, 0, 0, 0], uf: "SP", filters: EMPTY_FILTERS, sel: ["a", "b"] };
const savedDetail = {
  id: "q1",
  nome: "Cotação da família",
  leadId: null,
  lead: null,
  state: savedState,
  resumo: { min: 1234.5, nops: 2, vidas: 2 },
  createdAt: "2026-11-01T10:00:00.000Z",
  updatedAt: "2026-11-02T10:00:00.000Z",
};

function makeService() {
  const calls = { simulate: 0, updateQuote: 0, createQuote: 0, duplicateQuote: 0, deleteQuote: 0, shareQuote: 0, getQuote: 0 };
  const service: IPlanSimulatorService = {
    listQuotes: async () => [],
    getQuote: async () => {
      calls.getQuote += 1;
      return savedDetail;
    },
    createQuote: async () => {
      calls.createQuote += 1;
      return savedDetail;
    },
    updateQuote: async () => {
      calls.updateQuote += 1;
      return savedDetail;
    },
    duplicateQuote: async () => {
      calls.duplicateQuote += 1;
      return savedDetail;
    },
    deleteQuote: async () => {
      calls.deleteQuote += 1;
    },
    shareQuote: async () => {
      calls.shareQuote += 1;
      return { token: "t" };
    },
    simulate: async () => {
      calls.simulate += 1;
      return { rows: [], totalVidas: 2, ocultosPorVidas: 0, ocultosPorValor: 0, facets: { acomodacoes: {}, coparticipacoes: {}, contratacoes: {} } };
    },
    tableDetail: async () => {
      throw new Error("não esperado");
    },
    searchProviders: async () => [],
    searchLeads: async () => [],
  };
  return { service, calls };
}

let latest: PlanSimulatorHookValue;
function Probe() {
  latest = usePlanSimulatorContext();
  return latest.view === "results" ? <QuoteResults /> : null;
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function openSavedQuote(service: IPlanSimulatorService) {
  render(
    <PlanSimulatorProvider service={service}>
      <Probe />
    </PlanSimulatorProvider>,
  );
  await act(async () => {
    await latest.openQuote("q1");
  });
  await waitFor(() => expect(latest.view).toBe("results"));
}

describe("simulador de planos em somente leitura", () => {
  beforeEach(() => {
    mockReadOnly = false;
  });
  afterEach(() => cleanup());

  it("abre a cotação salva mostrando o resumo persistido, sem simular nem gravar", async () => {
    mockReadOnly = true;
    const { service, calls } = makeService();
    await openSavedQuote(service);

    expect(calls.getQuote).toBe(1);
    expect(screen.getByText("Resultado salvo da cotação")).toBeTruthy();
    expect(screen.getByText(/2 planos na proposta · a partir de R\$\s?1\.234,50\/mês/)).toBeTruthy();
    expect(screen.getByRole("status").textContent).toContain("somente leitura");
    expect(document.querySelector('fieldset[data-read-only="true"]')).toBeTruthy();
    expect((screen.getByLabelText("Nome da cotação") as HTMLInputElement).readOnly).toBe(true);

    // Tenta todas as escritas pela API do contexto: nada pode sair da tela.
    await act(async () => {
      latest.setLives(0, 7);
      latest.renameQuote("outro nome");
      latest.openNew();
      await latest.finishWizard();
      await latest.duplicate("q1");
      await latest.remove("q1");
      await latest.share();
    });
    await act(async () => {
      await wait(900);
    });

    expect(latest.draft.lives[0]).toBe(2);
    expect(latest.nome).toBe("Cotação da família");
    expect(latest.view).toBe("results");
    expect(calls).toEqual({ simulate: 0, updateQuote: 0, createQuote: 0, duplicateQuote: 0, deleteQuote: 0, shareQuote: 0, getQuote: 1 });
  });

  it("sem resumo salvo, explica em vez de mostrar erro", async () => {
    mockReadOnly = true;
    const { service } = makeService();
    service.getQuote = async () => ({ ...savedDetail, resumo: null });
    await openSavedQuote(service);

    expect(screen.getByText("Esta cotação não tem preços salvos.")).toBeTruthy();
    expect(latest.message).toBeNull();
  });

  it("fora da somente leitura mantém o comportamento: simula e salva automaticamente", async () => {
    const { service, calls } = makeService();
    // Sem planos na proposta: evita o aviso do next/image para planos ainda sem logo (comportamento antigo, fora do escopo).
    service.getQuote = async () => ({ ...savedDetail, state: { ...savedState, sel: [] } });
    await openSavedQuote(service);

    await waitFor(() => expect(calls.simulate).toBe(1), { timeout: 2000 });
    expect(screen.queryByText("Resultado salvo da cotação")).toBeNull();
    expect(document.querySelector('fieldset[data-read-only="true"]')).toBeNull();
    expect((screen.getByLabelText("Nome da cotação") as HTMLInputElement).readOnly).toBe(false);

    await act(async () => {
      latest.setLives(0, 3);
    });
    await waitFor(() => expect(calls.updateQuote).toBe(1), { timeout: 2000 });
    expect(calls.simulate).toBeGreaterThanOrEqual(2);
  });
});
