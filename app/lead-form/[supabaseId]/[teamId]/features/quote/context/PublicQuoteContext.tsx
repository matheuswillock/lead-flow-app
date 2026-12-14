"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { toast } from "@/components/smoothui/toast";
import { normalizeLeadPhoneDigits, sanitizeDocumentDigits } from "@/lib/masks";
import { publicQuoteService } from "../services/PublicQuoteService";
import type { QuoteDiagnosisResult } from "../services/IPublicQuoteService";
import {
  EMPTY_ANSWERS,
  firstInvalidStep,
  leadFormPatch,
  mergeFromLeadForm,
  toApiAnswers,
  validateStep,
  visibleSteps,
  type QuoteAnswers,
  type SharedLeadFields,
  type StepId,
} from "./quoteSteps";

export type QuoteView = "questions" | "analyzing" | "report" | "failed";

/** Ponte com o formulário de lead da outra aba: os dois escrevem no mesmo lead. */
export type LeadFormBridge = {
  read: () => SharedLeadFields & { customFields?: Record<string, unknown> };
  apply: (patch: SharedLeadFields) => void;
};

type PublicQuoteContextValue = {
  answers: QuoteAnswers;
  steps: StepId[];
  stepIndex: number;
  direction: 1 | -1;
  stepError: string | null;
  view: QuoteView;
  diagnosis: QuoteDiagnosisResult | null;
  generatedAt: string;
  simulateError: string | null;
  isCreating: boolean;
  clientLink: string | null;
  linkOpen: boolean;
  setAnswer: (patch: Partial<QuoteAnswers>) => void;
  next: (patch?: Partial<QuoteAnswers>) => void;
  back: () => void;
  skip: () => void;
  retrySimulation: () => void;
  editAnswers: () => void;
  newSimulation: () => void;
  createLeadWithQuote: () => Promise<void>;
  setLinkOpen: (open: boolean) => void;
  syncFromLeadForm: () => void;
  searchHospitals: (uf: string, query: string) => ReturnType<typeof publicQuoteService.searchHospitals>;
};

const PublicQuoteContext = createContext<PublicQuoteContextValue | null>(null);

/** Rascunho por time, no navegador do SDR. */
const draftKey = (teamId: string) => `lead-form-quote:${teamId}`;

type Draft = { answers: QuoteAnswers; stepIndex: number };

function readDraft(teamId: string): Draft | null {
  try {
    const raw = window.localStorage.getItem(draftKey(teamId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<Draft> | null;
    if (!parsed || typeof parsed !== "object" || !parsed.answers) return null;
    return { answers: { ...EMPTY_ANSWERS, ...parsed.answers }, stepIndex: Number(parsed.stepIndex) || 0 };
  } catch {
    return null;
  }
}

function writeDraft(teamId: string, draft: Draft | null) {
  try {
    if (draft) window.localStorage.setItem(draftKey(teamId), JSON.stringify(draft));
    else window.localStorage.removeItem(draftKey(teamId));
  } catch {
    // Navegação privada ou armazenamento bloqueado: o rascunho é só conveniência.
  }
}

const MIN_ANALYZING_MS = 900;

export function PublicQuoteProvider({
  teamId,
  legacySupabaseId,
  leadForm,
  children,
}: {
  teamId: string;
  legacySupabaseId?: string;
  leadForm: LeadFormBridge;
  children: ReactNode;
}) {
  const [answers, setAnswers] = useState<QuoteAnswers>(EMPTY_ANSWERS);
  const [stepIndex, setStepIndex] = useState(0);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [stepError, setStepError] = useState<string | null>(null);
  const [view, setView] = useState<QuoteView>("questions");
  const [diagnosis, setDiagnosis] = useState<QuoteDiagnosisResult | null>(null);
  const [generatedAt, setGeneratedAt] = useState(() => new Date().toISOString());
  const [simulateError, setSimulateError] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [linkOpen, setLinkOpen] = useState(false);
  const creatingRef = useRef(false);
  const simulateRunRef = useRef(0);
  const restoredRef = useRef(false);

  const steps = useMemo(() => visibleSteps(answers), [answers]);

  // Restaura o rascunho uma vez (depois de montar, para não divergir da renderização do servidor).
  useEffect(() => {
    if (restoredRef.current) return;
    restoredRef.current = true;
    const draft = readDraft(teamId);
    if (draft) {
      setAnswers(draft.answers);
      setStepIndex(Math.min(draft.stepIndex, visibleSteps(draft.answers).length - 1));
    }
  }, [teamId]);

  useEffect(() => {
    if (!restoredRef.current) return;
    writeDraft(teamId, { answers, stepIndex });
  }, [teamId, answers, stepIndex]);

  const syncFromLeadForm = useCallback(() => {
    setAnswers((current) => mergeFromLeadForm(current, leadForm.read()));
  }, [leadForm]);

  const setAnswer = useCallback((patch: Partial<QuoteAnswers>) => {
    setStepError(null);
    setAnswers((current) => ({ ...current, ...patch }));
  }, []);

  const runSimulation = useCallback(
    async (current: QuoteAnswers) => {
      const run = ++simulateRunRef.current;
      setView("analyzing");
      setSimulateError(null);
      setToken(null);
      const started = Date.now();
      try {
        const result = await publicQuoteService.simulate({ teamId, supabaseId: legacySupabaseId, answers: toApiAnswers(current) });
        const wait = MIN_ANALYZING_MS - (Date.now() - started);
        if (wait > 0 && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
          await new Promise((resolve) => setTimeout(resolve, wait));
        }
        if (run !== simulateRunRef.current) return;
        setDiagnosis(result);
        setGeneratedAt(new Date().toISOString());
        setView("report");
        window.scrollTo({ top: 0 });
      } catch (error) {
        if (run !== simulateRunRef.current) return;
        setSimulateError(error instanceof Error ? error.message : "Não foi possível montar o diagnóstico agora.");
        setView("failed");
      }
    },
    [legacySupabaseId, teamId],
  );

  const goTo = useCallback((index: number, dir: 1 | -1) => {
    setDirection(dir);
    setStepError(null);
    setStepIndex(Math.max(0, index));
  }, []);

  const advance = useCallback(
    (current: QuoteAnswers) => {
      const currentSteps = visibleSteps(current);
      const step = currentSteps[stepIndex];
      const error = step ? validateStep(step, current) : null;
      if (error) {
        setStepError(error);
        return;
      }
      leadForm.apply(leadFormPatch(current, leadForm.read()));
      if (stepIndex + 1 < currentSteps.length) {
        goTo(stepIndex + 1, 1);
        return;
      }
      const missing = firstInvalidStep(current);
      if (missing) {
        goTo(currentSteps.indexOf(missing), -1);
        setStepError(validateStep(missing, current));
        return;
      }
      void runSimulation(current);
    },
    [goTo, leadForm, runSimulation, stepIndex],
  );

  const next = useCallback(
    (patch?: Partial<QuoteAnswers>) => {
      const current = patch ? { ...answers, ...patch } : answers;
      if (patch) setAnswers(current);
      advance(current);
    },
    [advance, answers],
  );

  const back = useCallback(() => {
    if (stepIndex > 0) goTo(stepIndex - 1, -1);
  }, [goTo, stepIndex]);

  const skip = useCallback(() => {
    const step = steps[stepIndex];
    const cleared: Partial<QuoteAnswers> =
      step === "email" ? { email: "" } : step === "cnpj" ? { cnpj: "" } : step === "hospital" ? { hospital: null } : {};
    next(cleared);
  }, [next, stepIndex, steps]);

  const retrySimulation = useCallback(() => void runSimulation(answers), [answers, runSimulation]);

  const editAnswers = useCallback(() => {
    setToken(null);
    setView("questions");
    goTo(0, -1);
  }, [goTo]);

  const newSimulation = useCallback(() => {
    setToken(null);
    setDiagnosis(null);
    setAnswers({ ...EMPTY_ANSWERS, sdrId: answers.sdrId });
    setView("questions");
    goTo(0, 1);
  }, [answers.sdrId, goTo]);

  const createLeadWithQuote = useCallback(async () => {
    if (token) {
      setLinkOpen(true);
      return;
    }
    if (creatingRef.current) return;
    creatingRef.current = true;
    setIsCreating(true);
    try {
      const lead = leadForm.read();
      const result = await publicQuoteService.createLeadWithQuote({
        teamId,
        supabaseId: legacySupabaseId,
        assignedTo: answers.sdrId,
        contact: {
          name: answers.name.trim(),
          phone: normalizeLeadPhoneDigits(answers.phone),
          email: answers.email.trim() || undefined,
          cnpj: sanitizeDocumentDigits(answers.cnpj) || undefined,
        },
        customFields: lead.customFields && Object.keys(lead.customFields).length ? lead.customFields : undefined,
        answers: toApiAnswers(answers),
      });
      setToken(result.token);
      setLinkOpen(true);
      toast.success("Lead criado com a cotação.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível criar o lead com a cotação.");
    } finally {
      creatingRef.current = false;
      setIsCreating(false);
    }
  }, [answers, leadForm, legacySupabaseId, teamId, token]);

  const searchHospitals = useCallback(
    (uf: string, query: string) => publicQuoteService.searchHospitals({ teamId, supabaseId: legacySupabaseId, uf, query }),
    [legacySupabaseId, teamId],
  );

  const clientLink = token && typeof window !== "undefined" ? `${window.location.origin}/cotacao/${token}` : null;

  const value: PublicQuoteContextValue = {
    answers,
    steps,
    stepIndex: Math.min(stepIndex, steps.length - 1),
    direction,
    stepError,
    view,
    diagnosis,
    generatedAt,
    simulateError,
    isCreating,
    clientLink,
    linkOpen,
    setAnswer,
    next,
    back,
    skip,
    retrySimulation,
    editAnswers,
    newSimulation,
    createLeadWithQuote,
    setLinkOpen,
    syncFromLeadForm,
    searchHospitals,
  };

  return <PublicQuoteContext.Provider value={value}>{children}</PublicQuoteContext.Provider>;
}

export function usePublicQuote(): PublicQuoteContextValue {
  const context = useContext(PublicQuoteContext);
  if (!context) throw new Error("usePublicQuote deve ser usado dentro de PublicQuoteProvider.");
  return context;
}
