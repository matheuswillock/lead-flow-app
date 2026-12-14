"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Building2, Check, CircleDollarSign, Clock, Info, X } from "lucide-react";
import {
  brl0,
  brl2,
  buildDiagnosisReportModel,
  type DiagnosisReportData,
  type FindingIcon,
  type RichText,
} from "./diagnosisReportModel";

const FINDING_ICON: Record<FindingIcon, ReactNode> = {
  money: <CircleDollarSign aria-hidden />,
  info: <Info aria-hidden />,
  check: <Check aria-hidden />,
  clock: <Clock aria-hidden />,
  hospital: <Building2 aria-hidden />,
};

function Rich({ text }: { text: RichText }) {
  return (
    <>
      {text.map((part, index) =>
        typeof part === "string" ? (
          <span key={index}>{part}</span>
        ) : (
          <b key={index} className={part.numeric ? "tn" : undefined}>
            {part.strong}
          </b>
        ),
      )}
    </>
  );
}

/** Logo da operadora em fundo branco; sem logo, o nome. */
export function OperatorLogo({ name, logoPath }: { name: string; logoPath: string | null }) {
  const [failed, setFailed] = useState(false);
  return (
    <span className="dx-logo">
      {logoPath && !failed ? (
        <img src={logoPath} alt={name} onError={() => setFailed(true)} />
      ) : (
        <b>{name}</b>
      )}
    </span>
  );
}

const STEPS = (reduction: boolean) => [
  { title: "Conversa rápida", text: "Um consultor confirma as informações, tira dúvidas sobre rede e coparticipação e ajusta a escolha." },
  { title: "Proposta oficial", text: "Enviamos a proposta da operadora escolhida com o valor final e a regra de carências." },
  {
    title: "Documentos e ativação",
    text: `CNPJ ou MEI, documentos das pessoas e ${reduction ? "a carteirinha e os últimos boletos do plano atual" : "comprovante de endereço"}.`,
  },
];

/**
 * Laudo do diagnóstico (MVP), usado pelo SDR na aba Cotação e pelo cliente no link.
 * `toolbar` entra no topo (ações do SDR); `cta` é a ação da faixa final.
 */
export function DiagnosisReport({
  data,
  toolbar,
  cta,
}: {
  data: DiagnosisReportData;
  toolbar?: ReactNode;
  cta?: ReactNode;
}) {
  const model = useMemo(() => buildDiagnosisReportModel(data), [data]);
  const [barsReady, setBarsReady] = useState(false);

  useEffect(() => {
    // Barras crescem uma vez depois de montar (o CSS desliga a transição com movimento reduzido).
    const frame = requestAnimationFrame(() => setBarsReady(true));
    return () => cancelAnimationFrame(frame);
  }, []);

  const reduction = data.mode === "reduction";

  return (
    <div className="dx-lp">
      {toolbar}

      <section className="dx-band dx-hero">
        <div className="dx-in dx-hgrid">
          <div>
            <h1>{model.hero.title}</h1>
            {model.hero.big ? (
              <span className="dx-big">
                {brl0(model.hero.big.value)}
                <small>{model.hero.big.suffix}</small>
              </span>
            ) : null}
            <p className="dx-hsub" style={model.hero.big ? undefined : { marginTop: 14 }}>
              <Rich text={model.hero.sub} />
            </p>
            {model.dateLabel ? <p className="dx-date">Diagnóstico de {model.dateLabel}</p> : null}
          </div>
          {model.bars.length ? (
            <div className="dx-cmp">
              <h3>{model.comparisonTitle}</h3>
              {model.bars.map((bar) => (
                <div key={bar.key} className={bar.current ? "dx-crow now" : "dx-crow"}>
                  <OperatorLogo name={bar.label} logoPath={bar.logoPath} />
                  <span className="tr" aria-hidden>
                    <i style={{ width: bar.current || barsReady ? `${bar.width}%` : 0 }} />
                  </span>
                  <span className="vl">
                    {brl0(bar.value)}
                    {bar.note ? <small className={bar.current || !reduction ? "m" : undefined}>{bar.note}</small> : null}
                  </span>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      </section>

      <section className="dx-band dx-sec">
        <div className="dx-in">
          <h2>O que encontramos no seu perfil</h2>
          <p className="dx-lead">Comparamos as tabelas vigentes das operadoras para as idades, o estado e as preferências informadas.</p>
          <div className="dx-facts">
            {model.facts.map((fact) => (
              <div key={fact.label} className="dx-fact">
                <div className="l">{fact.label}</div>
                <div className="v">{fact.value}</div>
                {fact.detail ? <div className="d">{fact.detail}</div> : null}
              </div>
            ))}
          </div>
          <ul className="dx-find">
            {model.findings.map((finding, index) => (
              <li key={index} className={finding.tone === "neutral" ? undefined : finding.tone}>
                <span className="ic">{FINDING_ICON[finding.icon]}</span>
                <span>
                  <Rich text={finding.text} />
                </span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="dx-band dx-sec" style={{ paddingTop: 0 }}>
        <div className="dx-in">
          <h2>{model.cardsTitle}</h2>
          <p className="dx-lead">{model.cardsLead}</p>
          <div className="dx-cards">
            {model.cards.map((card) => (
              <article key={card.plan.chave} className={card.ribbon ? "dx-pc top1" : "dx-pc"}>
                {card.ribbon ? <span className="dx-rib">{card.ribbon}</span> : null}
                <div className="dx-ph">
                  <OperatorLogo name={card.plan.operadora} logoPath={card.plan.logoPath} />
                  <div>
                    <div className="op">{card.plan.operadora}</div>
                    <h3>{card.plan.plano}</h3>
                  </div>
                </div>
                <div className="dx-tags">
                  <span className="dx-tag">{card.plan.acomodacao}</span>
                  <span className="dx-tag">{card.plan.coparticipacao}</span>
                  <span className="dx-tag">Empresarial PME</span>
                </div>
                <div className="dx-price">
                  <b>{brl2(card.plan.total)}</b>
                  <span>/mês</span>
                </div>
                <div className="dx-pvida">{card.perPerson != null ? `${brl2(card.perPerson)} por pessoa, em média` : "para 1 pessoa"}</div>
                {card.savings && "monthly" in card.savings ? (
                  <div className={card.savings.low ? "dx-save low" : "dx-save"}>
                    <CircleDollarSign aria-hidden />
                    <span>
                      Economia de <b>{brl0(card.savings.monthly)}/mês</b> ({Math.round(card.savings.ratio * 100)}%) ·{" "}
                      <span className="tn">{brl0(card.savings.monthly * 12)}</span> por ano
                    </span>
                  </div>
                ) : card.savings ? (
                  <div className="dx-save low">
                    <Info aria-hidden />
                    <span>
                      <b>{brl0(card.savings.above)}</b> acima do valor atual
                    </span>
                  </div>
                ) : null}
                {card.reference ? (
                  <div className={card.reference.inNetwork ? "dx-ref y" : "dx-ref n"}>
                    {card.reference.inNetwork ? <Check aria-hidden /> : <X aria-hidden />}
                    <span>
                      <b>{card.reference.hospitalName}</b> {card.reference.inNetwork ? "está na rede" : "não está na rede deste plano"}
                      {card.reference.inNetwork ? <small>{card.reference.services || "Atendimento conforme a operadora"}</small> : null}
                    </span>
                  </div>
                ) : null}
                <table className="dx-ptab">
                  <tbody>
                    {card.ageRows.map((row, index) => (
                      <tr key={index}>
                        <td>
                          <span className="m">{row.label}</span> · {row.age} {row.age === 1 ? "ano" : "anos"}
                        </td>
                        <td>{row.price != null ? brl2(row.price) : "—"}</td>
                      </tr>
                    ))}
                    <tr>
                      <td>Total mensal</td>
                      <td>{brl2(card.plan.total)}</td>
                    </tr>
                  </tbody>
                </table>
                <details className="dx-rd">
                  <summary>
                    <Building2 aria-hidden />
                    {card.networkInState.length} {card.networkInState.length === 1 ? "hospital" : "hospitais"} na rede {model.stateIn}
                  </summary>
                  <ul className="dx-hl">
                    {card.networkInState.length ? (
                      card.networkInState.map((hospital, index) => (
                        <li key={index}>
                          {hospital.nome} {hospital.detail ? <small>· {hospital.detail}</small> : null}
                        </li>
                      ))
                    ) : (
                      <li>Rede não informada na tabela.</li>
                    )}
                  </ul>
                </details>
                <div className="dx-tab">{card.plan.tabela}</div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="dx-band dx-sec" style={{ paddingTop: 0 }}>
        <div className="dx-in">
          <h2>Próximos passos</h2>
          <p className="dx-lead">Do diagnóstico ao cartão do plano, sem complicação.</p>
          <div className="dx-steps3">
            {STEPS(reduction).map((step, index) => (
              <div key={step.title} className="dx-st">
                <div className="n">{index + 1}</div>
                <h4>{step.title}</h4>
                <p>{step.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="dx-band dx-cta">
        <div className="dx-in">
          <div>
            <h2>Quer seguir com uma dessas opções?</h2>
            <p>Fale com o seu consultor e receba a proposta oficial da operadora.</p>
          </div>
          {cta}
        </div>
      </section>

      <section className="dx-band dx-foot">
        <div className="dx-in">
          <p>
            Simulação com base nas tabelas PME vigentes. Valores mensais por pessoa conforme a faixa etária, sujeitos a confirmação pela
            operadora no momento da proposta, assim como a rede credenciada, as carências e as regras de aceitação.
          </p>
          <p>Rede: conferimos a lista de hospitais credenciados de cada plano na sua região.</p>
        </div>
      </section>
    </div>
  );
}
