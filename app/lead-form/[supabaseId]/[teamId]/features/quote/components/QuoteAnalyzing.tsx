"use client";

import { useEffect, useState } from "react";
import { Check } from "lucide-react";
import { ufIn } from "@/components/plan-simulator/diagnosis/diagnosisReportModel";

const CHECKS = ["Calculando as faixas etárias", "Comparando operadoras e preços", "Conferindo a rede hospitalar"];

/** "Montando o diagnóstico": três itens marcados em sequência enquanto a simulação roda. */
export function QuoteAnalyzing({ uf }: { uf: string }) {
  const [done, setDone] = useState(0);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setDone(CHECKS.length);
      return;
    }
    const timer = setInterval(() => setDone((count) => Math.min(CHECKS.length, count + 1)), 240);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className="dx-tf">
      <div className="dx-load dx-q enter" role="status" aria-live="polite">
        <h2>Montando o diagnóstico</h2>
        <p>Comparando as tabelas de planos {ufIn(uf)}.</p>
        <div className="dx-bar">
          <i style={{ width: `${(done / CHECKS.length) * 100}%` }} />
        </div>
        <ul className="dx-chk">
          {CHECKS.map((label, index) => (
            <li key={label} className={index < done ? "done" : undefined}>
              <span className="dot">
                <Check aria-hidden />
              </span>
              {label}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
