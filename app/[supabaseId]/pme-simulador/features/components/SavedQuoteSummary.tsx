import { brl } from "@/components/plan-simulator/format";
import { IconCheck } from "@/components/plan-simulator/Icons";
import type { QuoteSummary } from "../context/PlanSimulatorTypes";

export const SAVED_QUOTE_READ_ONLY_NOTICE =
  "Conta em modo somente leitura. Você vê o resumo salvo desta cotação, sem recalcular os preços. Regularize o pagamento para calcular de novo ou editar.";

type Props = { resumo: QuoteSummary | null; selecionados: number };

/** Resultado já calculado e salvo da cotação, mostrado no lugar da simulação quando a conta está em somente leitura. */
export function SavedQuoteSummary({ resumo, selecionados }: Props) {
  const min = resumo?.min ?? null;
  return (
    <section className="card prop" aria-labelledby="h-saved">
      <div className="head">
        <div className="ic"><IconCheck /></div>
        <div className="grow">
          <h2 id="h-saved">Resultado salvo da cotação</h2>
          <p>
            {selecionados} {selecionados === 1 ? "plano" : "planos"} na proposta
            {min != null ? ` · a partir de ${brl(min)}/mês` : ""}
          </p>
        </div>
      </div>
      {min == null ?<p className="foot">Esta cotação não tem preços salvos.</p> : null}
      <p className="foot" role="status">{SAVED_QUOTE_READ_ONLY_NOTICE}</p>
    </section>
  );
}
