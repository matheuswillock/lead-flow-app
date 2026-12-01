"use client";

import { useEffect, useState } from "react";
import ButtonCopy from "@/components/smoothui/button-copy";
import { IconX } from "@/components/plan-simulator/Icons";
import { usePlanSimulatorContext } from "../context/PlanSimulatorContext";
import type { QuoteLeadSummary } from "../context/PlanSimulatorTypes";

function whatsappHref(phone: string | null | undefined, message: string): string {
  const digits = (phone ?? "").replace(/\D/g, "");
  const normalized = digits.length === 10 || digits.length === 11 ? `55${digits}` : digits;
  const base = normalized.length >= 12 ? `https://wa.me/${normalized}` : "https://wa.me/";
  return `${base}?text=${encodeURIComponent(message)}`;
}

/** Envio ao cliente: gera o link (snapshot imutável), copia com ButtonCopy, vincula lead opcional ou abre no WhatsApp. */
export function SendDialog() {
  const ctx = usePlanSimulatorContext();
  const [leadQuery, setLeadQuery] = useState("");
  const [leadResults, setLeadResults] = useState<QuoteLeadSummary[]>([]);
  const [searchingLead, setSearchingLead] = useState(false);
  const [attachingLead, setAttachingLead] = useState(false);
  const count = ctx.draft.sel.length;

  useEffect(() => {
    if (ctx.sendOpen && !ctx.shareUrl && count > 0) void ctx.share();
    // Só ao abrir: o link é gerado com o estado do momento.
  }, [ctx.sendOpen]);

  const { sendOpen, setSendOpen, searchLeads } = ctx;
  useEffect(() => {
    if (!sendOpen) {
      setLeadQuery("");
      setLeadResults([]);
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSendOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [sendOpen, setSendOpen]);

  useEffect(() => {
    if (!sendOpen || !leadQuery.trim()) {
      setLeadResults([]);
      setSearchingLead(false);
      return;
    }
    let cancelled = false;
    setSearchingLead(true);
    const timer = setTimeout(() => {
      void searchLeads(leadQuery).then((rows) => {
        if (cancelled) return;
        setLeadResults(rows);
        setSearchingLead(false);
      });
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [sendOpen, leadQuery, searchLeads]);

  if (!ctx.sendOpen) return null;

  const message = ctx.shareUrl
    ? `Olá! Segue a cotação de planos de saúde (${ctx.nome}). Pelo link você vê as operadoras, os planos e os detalhes: ${ctx.shareUrl}`
    : "";

  async function copy() {
    if (!ctx.shareUrl) return;
    await navigator.clipboard?.writeText(ctx.shareUrl);
  }

  async function handleSelectLead(nextLead: QuoteLeadSummary | null) {
    setAttachingLead(true);
    try {
      const ok = await ctx.attachLead(nextLead);
      if (ok && nextLead) {
        setLeadQuery("");
        setLeadResults([]);
      }
    } finally {
      setAttachingLead(false);
    }
  }

  return (
    <>
      <div className="scrim" id="dScrim" onClick={() => ctx.setSendOpen(false)} />
      <div className="dlg" role="dialog" aria-modal="true" aria-labelledby="dTitle">
        <div className="dh">
          <h3 id="dTitle">Enviar ao cliente</h3>
          <button type="button" className="x" aria-label="Fechar" onClick={() => ctx.setSendOpen(false)}><IconX /></button>
        </div>
        {count === 0 ? (
          <>
            <p className="muted">O cliente só vê os planos que você incluir. Abra uma operadora, escolha a tabela e clique em <b style={{ color: "var(--fg)" }}>Incluir</b> nos planos que quer mandar.</p>
            <div className="dacts"><button type="button" className="btn pri" onClick={() => ctx.setSendOpen(false)}>Entendi</button></div>
          </>
        ) : (
          <>
            <p className="muted">
              O cliente abre a cotação <b style={{ color: "var(--fg)" }}>{ctx.nome}</b> e vê só os <b style={{ color: "var(--fg)" }}>{count} {count === 1 ? "plano escolhido" : "planos escolhidos"}</b>, com valores e todos os detalhes, como estão agora.
            </p>

            <div className="lead-link-box">
              <label className="lbl" htmlFor="dLeadSearch">Lead do CRM (opcional)</label>
              {ctx.lead ? (
                <div className="lead-selected">
                  <div className="lead-selected-info">
                    <b>{ctx.lead.name}</b>
                    <span>{[ctx.lead.phone, ctx.lead.email, ctx.lead.cnpj].filter(Boolean).join(" · ") || ctx.lead.leadCode}</span>
                  </div>
                  <button
                    type="button"
                    className="btn"
                    disabled={attachingLead}
                    onClick={() => void handleSelectLead(null)}
                  >
                    Desvincular
                  </button>
                </div>
              ) : (
                <div className="lead-search-wrap">
                  <input
                    id="dLeadSearch"
                    type="search"
                    placeholder="Buscar por nome, e-mail, documento ou telefone…"
                    value={leadQuery}
                    disabled={attachingLead}
                    onChange={(e) => setLeadQuery(e.target.value)}
                    autoComplete="off"
                  />
                  {leadQuery.trim() ? (
                    <div className="lead-results" role="listbox" aria-label="Leads encontrados">
                      {searchingLead ? (
                        <div className="lead-result-empty">Buscando leads…</div>
                      ) : leadResults.length === 0 ? (
                        <div className="lead-result-empty">Nenhum lead encontrado no CRM.</div>
                      ) : (
                        leadResults.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            className="lead-result-item"
                            disabled={attachingLead}
                            onClick={() => void handleSelectLead(item)}
                          >
                            <b>{item.name}</b>
                            <span>{[item.phone, item.email, item.cnpj].filter(Boolean).join(" · ") || item.leadCode}</span>
                          </button>
                        ))
                      )}
                    </div>
                  ) : null}
                </div>
              )}
            </div>

            <label className="lbl" htmlFor="dLink">Link da cotação</label>
            <div className="linkrow">
              <input id="dLink" readOnly value={ctx.shareUrl ?? "Gerando link…"} onFocus={(e) => e.target.select()} />
              <ButtonCopy
                disabled={!ctx.shareUrl}
                onCopy={copy}
              />
            </div>
            <div className="dacts">
              <a className="btn" href={whatsappHref(ctx.lead?.phone, message)} target="_blank" rel="noopener noreferrer" aria-disabled={!ctx.shareUrl}>Enviar pelo WhatsApp</a>
              <button type="button" className="btn" disabled={!ctx.shareUrl} onClick={() => ctx.shareUrl && window.open(ctx.shareUrl, "_blank", "noopener")}>Ver como o cliente</button>
            </div>
            <p className="dnote">O link guarda a cotação como está agora. Se mudar vidas ou filtros depois, gere um link novo.</p>
          </>
        )}
      </div>
    </>
  );
}
