"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { ArrowRight, Building2, Check, ChevronDown, ChevronUp, Info, Plus, X } from "lucide-react";
import { planOperatorLogoPath } from "@/lib/planCatalog/planCatalogTransform";
import { usePublicLeadFormContext } from "../../context/PublicLeadFormContext";
import { usePublicQuote } from "../context/PublicQuoteContext";
import {
  CHOICES,
  CURRENT_OPERATORS,
  MAX_PEOPLE,
  STEP_COPY,
  formatCents,
  formatCnpj,
  formatPhone,
  isChoiceStep,
  type ChoiceOption,
  type QuoteAnswers,
  type QuoteHospital,
  type StepId,
} from "../context/quoteSteps";

const letter = (index: number) => String.fromCharCode(65 + index);
const PICK_DELAY_MS = 280;

/** Valor salvo da etapa de escolha, para marcar a opção ativa. */
function choiceValue(step: StepId, answers: QuoteAnswers): string {
  if (step === "sdr") return answers.sdrId;
  return String(answers[step as keyof QuoteAnswers] ?? "");
}

function patchFor(step: StepId, value: string): Partial<QuoteAnswers> {
  return step === "sdr" ? { sdrId: value } : ({ [step]: value } as Partial<QuoteAnswers>);
}

function ErrorLine({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div className="dx-err" role="alert">
      <Info aria-hidden />
      {message}
    </div>
  );
}

function OkButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <>
      <button type="button" className="dx-ok" onClick={onClick}>
        {label} <Check aria-hidden />
      </button>
      <span className="dx-hint">
        pressione <b>Enter ↵</b>
      </span>
    </>
  );
}

function ChoiceList({
  options,
  selected,
  onPick,
}: {
  options: ChoiceOption[];
  selected: string;
  onPick: (value: string) => void;
}) {
  return (
    <div className="dx-opts" role="radiogroup">
      {options.map((option, index) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={selected === option.value}
          className={selected === option.value ? "dx-opt on" : "dx-opt"}
          onClick={() => onPick(option.value)}
        >
          <span className="k" aria-hidden>
            {letter(index)}
          </span>
          <span className="tx">{option.label}</span>
        </button>
      ))}
    </div>
  );
}

function OperatorGrid({ selected, onPick }: { selected: string; onPick: (value: string) => void }) {
  return (
    <div className="dx-opgrid" role="radiogroup">
      {CURRENT_OPERATORS.map((name, index) => {
        const isOther = name === "Outra" || name === "Unimed";
        return (
          <button
            key={name}
            type="button"
            role="radio"
            aria-checked={selected === name}
            className={selected === name ? "dx-opt lg on" : "dx-opt lg"}
            onClick={() => onPick(name)}
          >
            <span className="lb">
              {isOther ? (
                <b>{name}</b>
              ) : (
                <img src={planOperatorLogoPath(name)} alt="" />
              )}
            </span>
            <span className="tx">
              <span className="k" aria-hidden>
                {letter(index)}
              </span>
              {name === "Outra" ? "Outra operadora" : name}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function AgesInput({ ages, onChange }: { ages: string[]; onChange: (ages: string[]) => void }) {
  const list = ages.length ? ages : [""];
  const inputs = useRef<Array<HTMLInputElement | null>>([]);
  const focusLast = useRef(false);

  useEffect(() => {
    if (focusLast.current) {
      inputs.current[list.length - 1]?.focus();
      focusLast.current = false;
      return;
    }
    const empty = inputs.current.find((input) => input && !input.value);
    (empty ?? inputs.current[list.length - 1])?.focus({ preventScroll: true });
    // Foco só na montagem e ao acrescentar uma pessoa.
  }, [list.length]);

  return (
    <div className="dx-ages">
      {list.map((age, index) => {
        const label = index === 0 ? "Titular" : `Pessoa ${index + 1}`;
        return (
          <div key={index} className="dx-arow">
            <label htmlFor={`dx-age-${index}`}>{label}</label>
            <input
              id={`dx-age-${index}`}
              ref={(element) => {
                inputs.current[index] = element;
              }}
              className="tn"
              inputMode="numeric"
              maxLength={3}
              placeholder="idade"
              value={age}
              aria-label={`Idade ${index === 0 ? "do titular" : `da pessoa ${index + 1}`}`}
              onChange={(event) => {
                const next = [...list];
                next[index] = event.target.value.replace(/\D/g, "");
                onChange(next);
              }}
            />
            <button
              type="button"
              className="x"
              aria-label={`Remover ${label.toLowerCase()}`}
              hidden={list.length === 1}
              onClick={() => onChange(list.filter((_, k) => k !== index))}
            >
              <X aria-hidden />
            </button>
          </div>
        );
      })}
      <button
        type="button"
        className="dx-add"
        onClick={() => {
          if (list.length >= MAX_PEOPLE) return;
          focusLast.current = true;
          onChange([...list, ""]);
        }}
      >
        <Plus aria-hidden />
        Adicionar pessoa
      </button>
    </div>
  );
}

function HospitalSearch({ uf, chosen, onChoose }: { uf: string; chosen: QuoteHospital | null; onChoose: (hospital: QuoteHospital | null) => void }) {
  const { searchHospitals } = usePublicQuote();
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<QuoteHospital[]>([]);
  const [status, setStatus] = useState<"idle" | "loading" | "error">("idle");
  const [highlight, setHighlight] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const requestRef = useRef(0);

  useEffect(() => {
    inputRef.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    const term = query.trim();
    if (term.length < 2) {
      setHits([]);
      setStatus("idle");
      return;
    }
    const request = ++requestRef.current;
    setStatus("loading");
    const timer = setTimeout(() => {
      searchHospitals(uf, term)
        .then((result) => {
          if (request !== requestRef.current) return;
          setHits(result);
          setHighlight(0);
          setStatus("idle");
        })
        .catch(() => {
          if (request === requestRef.current) setStatus("error");
        });
    }, 250);
    return () => clearTimeout(timer);
  }, [query, searchHospitals, uf]);

  const choose = (hospital: QuoteHospital) => {
    onChoose(hospital);
    setQuery("");
    setHits([]);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (!hits.length) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setHighlight((index) => Math.min(hits.length - 1, index + 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setHighlight((index) => Math.max(0, index - 1));
    } else if (event.key === "Enter") {
      event.preventDefault();
      event.stopPropagation();
      choose(hits[highlight]);
    }
  };

  return (
    <>
      <input
        ref={inputRef}
        className="dx-inp"
        type="text"
        autoComplete="off"
        placeholder="Digite o nome do hospital"
        aria-label="Buscar hospital de referência"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        onKeyDown={onKeyDown}
      />
      {chosen ? (
        <span className="dx-chosen">
          <Building2 aria-hidden />
          {chosen.nome}
          <button type="button" aria-label="Remover hospital" onClick={() => onChoose(null)}>
            <X aria-hidden />
          </button>
        </span>
      ) : null}
      <div className="dx-hres" role="listbox" aria-label="Hospitais encontrados" aria-busy={status === "loading"}>
        {status === "error" ? (
          <p className="dx-hint" style={{ display: "block" }} role="alert">
            Não foi possível buscar agora. Confira a internet e tente de novo.
          </p>
        ) : query.trim().length >= 2 && status === "idle" && !hits.length ? (
          <p className="dx-hint" style={{ display: "block" }}>
            Nenhum hospital com esse nome na rede do estado. Tente outra palavra.
          </p>
        ) : (
          hits.map((hit, index) => (
            <button
              key={hit.id}
              type="button"
              role="option"
              aria-selected={index === highlight}
              className={index === highlight ? "dx-hit on" : "dx-hit"}
              onClick={() => choose(hit)}
            >
              {hit.nome}
              <small>{[hit.bairro, hit.cidade].filter(Boolean).join(" · ")}</small>
            </button>
          ))
        )}
      </div>
    </>
  );
}

/** Uma pergunta por tela, como no MVP: Enter avança, letras escolhem, ↑↓ navegam. */
export function QuoteQuestion() {
  const { answers, steps, stepIndex, direction, stepError, setAnswer, next, back, skip } = usePublicQuote();
  const { sdrs } = usePublicLeadFormContext();
  const step = steps[stepIndex];
  const copy = STEP_COPY[step];
  const isLast = stepIndex === steps.length - 1;
  const textRef = useRef<HTMLInputElement>(null);
  const pickTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    textRef.current?.focus({ preventScroll: true });
    const input = textRef.current;
    try {
      // Cursor no fim do texto já preenchido. Campo de e-mail não aceita seleção e lança erro.
      input?.setSelectionRange(input.value.length, input.value.length);
    } catch {
      // Sem seleção nesse tipo de campo: só o foco basta.
    }
  }, [step]);

  useEffect(() => () => {
    if (pickTimer.current) clearTimeout(pickTimer.current);
  }, []);

  const options: ChoiceOption[] | null =
    step === "sdr" ? sdrs.map((sdr) => ({ value: sdr.id, label: sdr.name })) : CHOICES[step] ?? null;

  const pick = (value: string) => {
    setAnswer(patchFor(step, value));
    if (pickTimer.current) clearTimeout(pickTimer.current);
    pickTimer.current = setTimeout(() => next(patchFor(step, value)), PICK_DELAY_MS);
  };

  const choice = isChoiceStep(step);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    if (event.key === "Enter" && !event.shiftKey) {
      if (target.tagName === "BUTTON") return;
      event.preventDefault();
      next();
      return;
    }
    if (!choice || target.tagName === "INPUT" || event.metaKey || event.ctrlKey || event.altKey) return;
    if (/^[a-z]$/i.test(event.key)) {
      const index = event.key.toUpperCase().charCodeAt(0) - 65;
      const list = step === "currentOperator" ? CURRENT_OPERATORS.map((name) => ({ value: name, label: name })) : options ?? [];
      if (list[index]) pick(list[index].value);
    }
  };

  let body: React.ReactNode = null;
  if (step === "currentOperator") {
    body = <OperatorGrid selected={answers.currentOperator} onPick={pick} />;
  } else if (options) {
    body = options.length ? (
      <ChoiceList options={options} selected={choiceValue(step, answers)} onPick={pick} />
    ) : (
      <p className="dx-qs">Nenhum SDR disponível para este time. Fale com o gestor do time.</p>
    );
  } else if (step === "ages") {
    body = <AgesInput ages={answers.ages} onChange={(ages) => setAnswer({ ages })} />;
  } else if (step === "currentMonthly") {
    body = (
      <div className="dx-money">
        <span>R$</span>
        <input
          ref={textRef}
          className="dx-inp tn"
          inputMode="numeric"
          placeholder="0,00"
          aria-label="Valor mensal atual em reais"
          value={answers.currentMonthlyCents ? formatCents(answers.currentMonthlyCents) : ""}
          onChange={(event) => {
            const digits = event.target.value.replace(/\D/g, "").slice(0, 9);
            setAnswer({ currentMonthlyCents: digits ? Number(digits) : null });
          }}
        />
      </div>
    );
  } else if (step === "hospital") {
    body = <HospitalSearch uf={answers.uf} chosen={answers.hospital} onChoose={(hospital) => setAnswer({ hospital })} />;
  } else {
    const field = step as "name" | "phone" | "email" | "cnpj";
    const format = field === "phone" ? (value: string) => formatPhone(value, answers.phoneCountry) : field === "cnpj" ? formatCnpj : (value: string) => value;
    body = (
      <input
        ref={textRef}
        className={field === "cnpj" || field === "phone" ? "dx-inp tn" : "dx-inp"}
        type={field === "email" ? "email" : field === "phone" ? "tel" : "text"}
        inputMode={field === "phone" ? "tel" : field === "cnpj" ? "numeric" : undefined}
        autoComplete="off"
        aria-label={copy.question}
        placeholder={
          field === "name" ? "Nome completo" : field === "phone" ? "(11) 98765-4321" : field === "email" ? "nome@email.com" : "00.000.000/0000-00"
        }
        value={answers[field]}
        onChange={(event) => setAnswer({ [field]: format(event.target.value) } as Partial<QuoteAnswers>)}
      />
    );
  }

  const okLabel = isLast ? (step === "hospital" && !answers.hospital ? "Ver diagnóstico sem hospital" : "Ver diagnóstico") : "OK";

  return (
    <div className="dx-tf" onKeyDown={onKeyDown}>
      <div key={step} className={direction > 0 ? "dx-q enter" : "dx-q back"}>
        <div className="dx-qh">
          <span className="dx-qn">
            {stepIndex + 1}
            <ArrowRight aria-hidden />
          </span>
          <div>
            <h2 className="dx-qt">
              {copy.question}
            </h2>
            {copy.hint ? <p className="dx-qs">{copy.hint}</p> : null}
          </div>
        </div>
        <div className="dx-qb">
          {body}
          <div className="dx-acts">
            {!choice || choiceValue(step, answers) ? <OkButton label={okLabel} onClick={() => next()} /> : null}
            {copy.optional && step !== "hospital" ? (
              <button type="button" className="dx-skip" onClick={skip}>
                Pular
              </button>
            ) : null}
          </div>
          <ErrorLine message={stepError} />
        </div>
      </div>
      <div className="dx-nav">
        <button type="button" aria-label="Pergunta anterior" disabled={stepIndex === 0} onClick={back}>
          <ChevronUp aria-hidden />
        </button>
        <button type="button" aria-label="Próxima pergunta" onClick={() => next()}>
          <ChevronDown aria-hidden />
        </button>
      </div>
    </div>
  );
}
