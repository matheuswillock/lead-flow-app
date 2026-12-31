"use client";

import { useMemo } from "react";
import { FilePlus2, Link2, Pencil, RotateCcw } from "lucide-react";
import { PlanSimulatorShell } from "@/components/plan-simulator/PlanSimulatorShell";
import { DiagnosisReport } from "@/components/plan-simulator/diagnosis/DiagnosisReport";
import type { DiagnosisReportData } from "@/components/plan-simulator/diagnosis/diagnosisReportModel";
import { usePublicLeadFormContext } from "../../context/PublicLeadFormContext";
import { usePublicQuote } from "../context/PublicQuoteContext";
import { parseAges } from "../context/quoteSteps";
import { QuoteQuestion } from "../components/QuoteQuestion";
import { QuoteAnalyzing } from "../components/QuoteAnalyzing";
import { QuoteLinkDialog } from "../components/QuoteLinkDialog";

/** Aba Cotação: perguntas, análise e laudo, no visual do simulador. */
export function PublicQuoteContainer() {
  const { whatsAppStudioEnabled } = usePublicLeadFormContext();
  const quote = usePublicQuote();
  const { answers, view, diagnosis } = quote;

  const reportData = useMemo<DiagnosisReportData | null>(() => {
    if (!diagnosis || answers.mode === "") return null;
    const reduction = answers.mode === "reduction";
    return {
      mode: answers.mode,
      firstName: answers.name.trim().split(/\s+/)[0] ?? "",
      uf: answers.uf,
      ages: parseAges(answers.ages).filter((age): age is number => age !== null),
      currentOperator: reduction ? answers.currentOperator || null : null,
      currentAccommodation: reduction ? answers.currentAccommodation || null : null,
      currentHasCopay: reduction && answers.currentHasCopay ? answers.currentHasCopay === "yes" : null,
      timeInPlan: reduction ? answers.timeInPlan || null : null,
      desiredAccommodation: reduction ? null : answers.desiredAccommodation || null,
      hospital: diagnosis.hospital,
      market: diagnosis.market,
      plans: diagnosis.plans,
      generatedAt: quote.generatedAt,
    };
  }, [answers, diagnosis, quote.generatedAt]);

  const progress = view === "questions" ? Math.round((quote.stepIndex / quote.steps.length) * 100) : 100;

  return (
    <PlanSimulatorShell>
      {view !== "report" ? (
        <div className="dx-prog" role="progressbar" aria-label="Progresso da cotação" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
          <i style={{ width: `${progress}%` }} />
        </div>
      ) : null}

      {view === "questions" ? <QuoteQuestion /> : null}
      {view === "analyzing" ? <QuoteAnalyzing uf={answers.uf} /> : null}
      {view === "failed" ? (
        <div className="dx-tf">
          <div className="dx-empty" role="alert">
            <h2 className="dx-qt">Não foi possível montar o diagnóstico</h2>
            <p>{quote.simulateError}</p>
            <div className="dx-acts">
              <button type="button" className="dx-ok" onClick={quote.retrySimulation}>
                Tentar de novo
              </button>
              <button type="button" className="dx-skip" onClick={quote.editAnswers}>
                Editar respostas
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {view === "report" && reportData ? (
        reportData.plans.length ? (
          <DiagnosisReport
            data={reportData}
            toolbar={
              <div className="dx-toolbar">
                <span className="dx-tname">
                  Diagnóstico de <b>{answers.name.trim() || "cliente"}</b>
                </span>
                <button type="button" className="dx-wbtn gh" onClick={quote.editAnswers} disabled={quote.isCreating}>
                  <Pencil aria-hidden />
                  <span>
                    Editar<span className="lx"> respostas</span>
                  </span>
                </button>
                <button type="button" className="dx-wbtn gh" onClick={quote.newSimulation} disabled={quote.isCreating}>
                  <RotateCcw aria-hidden />
                  <span>
                    Nova<span className="lx"> simulação</span>
                  </span>
                </button>
                <button type="button" className="dx-wbtn" onClick={() => void quote.createLeadWithQuote()} disabled={quote.isCreating} aria-busy={quote.isCreating}>
                  {quote.clientLink ? <Link2 aria-hidden /> : <FilePlus2 aria-hidden />}
                  {quote.clientLink ? "Ver link do cliente" : quote.isCreating ? "Criando o lead…" : "Criar lead com cotação"}
                </button>
              </div>
            }
            cta={
              <button type="button" className="dx-wbtn" onClick={() => void quote.createLeadWithQuote()} disabled={quote.isCreating}>
                {quote.clientLink ? <Link2 aria-hidden /> : <FilePlus2 aria-hidden />}
                {quote.clientLink ? "Ver link do cliente" : "Criar lead com cotação"}
              </button>
            }
          />
        ) : (
          <div className="dx-tf">
            <div className="dx-empty">
              <h2 className="dx-qt">Nenhum plano para esse perfil</h2>
              <p>Não encontramos planos do catálogo para essas idades neste estado. Revise as respostas e tente de novo.</p>
              <button type="button" className="dx-ok" onClick={quote.editAnswers}>
                Editar respostas
              </button>
            </div>
          </div>
        )
      ) : null}

      <QuoteLinkDialog
        open={quote.linkOpen}
        onOpenChange={quote.setLinkOpen}
        link={quote.clientLink}
        clientName={answers.name}
        clientPhone={answers.phone}
        clientPhoneCountry={answers.phoneCountry}
        useWhatsAppStudio={whatsAppStudioEnabled}
      />
    </PlanSimulatorShell>
  );
}
