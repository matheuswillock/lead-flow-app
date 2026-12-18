"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Calculator, ExternalLink } from "lucide-react";
import ButtonCopy from "@/components/smoothui/button-copy";
import { Badge } from "@/components/reui/badge";
import { Button } from "@/components/reui/button";
import { Skeleton } from "@/components/reui/skeleton";
import { API_CLIENT_BASE } from "@/lib/route-map";
import type { Output } from "@/lib/output";

type LeadQuoteItem = {
  id: string;
  nome: string;
  leadId: string | null;
  uf: string | null;
  vidas: number;
  selecionados: number;
  resumo: { min: number | null; nops: number; vidas: number } | null;
  shareToken: string | null;
  shareCreatedAt: string | null;
  ownerName: string | null;
  /** "public_lead_form" = montada na aba Cotação do formulário de captação. */
  source?: "simulator" | "public_lead_form";
  createdAt: string;
  updatedAt: string;
};

function formatBrl(value: number): string {
  return value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function LeadQuotesTab({
  leadId,
  teamId,
  supabaseId,
  enabled = true,
}: {
  leadId: string;
  teamId: string;
  supabaseId: string;
  enabled?: boolean;
}) {
  const [quotes, setQuotes] = useState<LeadQuoteItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled || !leadId || !teamId || !supabaseId) return;
    let cancelled = false;
    setLoading(true);
    setError(null);

    void fetch(`${API_CLIENT_BASE}/leads/${leadId}/quotes`, {
      headers: {
        "x-supabase-user-id": supabaseId,
        "x-team-id": teamId,
      },
      cache: "no-store",
    })
      .then(async (res) => {
        const output = (await res.json().catch(() => null)) as Output | null;
        if (!res.ok || !output?.isValid) {
          throw new Error(output?.errorMessages?.[0] ?? "Não foi possível carregar as cotações.");
        }
        return (Array.isArray(output.result) ? output.result : []) as LeadQuoteItem[];
      })
      .then((rows) => {
        if (!cancelled) setQuotes(rows);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "Não foi possível carregar as cotações.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [enabled, leadId, teamId, supabaseId]);

  if (loading) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-24 w-full rounded-xl" />
        <Skeleton className="h-24 w-full rounded-xl" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
        {error}
      </div>
    );
  }

  if (quotes.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed p-6 text-center">
        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-muted text-muted-foreground">
          <Calculator className="h-5 w-5" />
        </div>
        <div className="space-y-1">
          <p className="text-sm font-medium">Nenhuma cotação vinculada</p>
          <p className="text-xs text-muted-foreground">
            Vincule uma cotação a este lead ao clicar em &ldquo;Enviar ao cliente&rdquo; no Simulador de Planos.
          </p>
        </div>
        <Button asChild size="sm" variant="outline">
          <Link href={`/${supabaseId}/pme-simulador`}>Abrir Simulador de Planos</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {quotes.map((quote) => {
        const shareUrl =
          quote.shareToken && typeof window !== "undefined"
            ? `${window.location.origin}/cotacao/${quote.shareToken}`
            : quote.shareToken
              ? `/cotacao/${quote.shareToken}`
              : null;

        return (
          <div
            key={quote.id}
            className="rounded-xl border border-border/70 bg-card p-4 transition-colors hover:border-border"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-2">
                  <span className="truncate text-sm font-semibold text-foreground">{quote.nome}</span>
                  {quote.uf ? (
                    <Badge variant="outline" className="text-[11px]">
                      {quote.uf}
                    </Badge>
                  ) : null}
                  {quote.source === "public_lead_form" ? (
                    <Badge
                      variant="outline"
                      className="border-semantic-info-border bg-semantic-info-surface text-[11px] text-semantic-info"
                    >
                      Formulário
                    </Badge>
                  ) : null}
                </div>
                <p className="text-xs text-muted-foreground">
                  {quote.vidas} {quote.vidas === 1 ? "vida" : "vidas"}
                  {quote.selecionados > 0
                    ? ` · ${quote.selecionados} ${quote.selecionados === 1 ? "plano escolhido" : "planos escolhidos"}`
                    : ""}
                  {quote.ownerName ? ` · por ${quote.ownerName}` : ""}
                </p>
              </div>

              {quote.resumo?.min != null ? (
                <div className="text-right">
                  <div className="text-[11px] text-muted-foreground">a partir de</div>
                  <div className="text-sm font-semibold text-primary tabular-nums">
                    {formatBrl(quote.resumo.min)}
                  </div>
                </div>
              ) : null}
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border/50 pt-3">
              <span className="text-[11px] text-muted-foreground">
                Atualizada em {formatDateTime(quote.updatedAt)}
              </span>

              <div className="flex items-center gap-2">
                {shareUrl ? (
                  <>
                    <ButtonCopy
                      className="h-8 min-h-8 w-8 min-w-8 p-0"
                      onCopy={() => navigator.clipboard?.writeText(shareUrl)}
                    />
                    <Button asChild size="sm" variant="outline" className="h-8 gap-1.5 text-xs">
                      <a href={`/cotacao/${quote.shareToken}`} target="_blank" rel="noopener noreferrer">
                        Ver cotação
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </Button>
                  </>
                ) : (
                  <Button asChild size="sm" variant="outline" className="h-8 text-xs">
                    <Link href={`/${supabaseId}/pme-simulador`}>Abrir no simulador</Link>
                  </Button>
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
