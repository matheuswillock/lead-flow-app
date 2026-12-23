"use client";

import { useMemo } from "react";
import { AlertCircle, ArrowRight, Plus, ReceiptText, SearchX } from "lucide-react";
import { ReadOnlyActionGuard } from "@/app/[supabaseId]/components/ReadOnlyActionGuard";
import { useIsReadOnlyAccess } from "@/app/[supabaseId]/components/useIsReadOnlyAccess";
import { Alert, AlertDescription, AlertTitle } from "@/components/reui/alert";
import { Button } from "@/components/reui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/reui/empty";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/reui/select";
import { Skeleton } from "@/components/reui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/reui/tabs";
import { useComissoesContext } from "../context/ComissoesContext";
import { CommissionDetailSheet } from "../components/CommissionDetailSheet";
import { CommissionFormSheet } from "../components/CommissionFormSheet";
import { CommissionMonthlyTable } from "../components/CommissionMonthlyTable";
import { CommissionStatsStrip } from "../components/CommissionStatsStrip";
import { CommissionsTable } from "../components/CommissionsTable";
import { UncommissionedSalesSheet } from "../components/UncommissionedSalesSheet";
import { CommissionFiltersBar } from "./CommissionFiltersBar";

function yearOptions(selectedYear: number): number[] {
  const current = new Date().getFullYear();
  const years = new Set<number>([selectedYear]);
  for (let year = current + 1; year >= current - 4; year -= 1) years.add(year);
  return [...years].sort((a, b) => b - a);
}

function TableSkeleton() {
  return (
    <div className="flex flex-col gap-2" aria-hidden>
      {Array.from({ length: 8 }).map((_, index) => (
        <Skeleton key={index} className="h-16 w-full rounded-lg" />
      ))}
    </div>
  );
}

export function ComissoesContainer() {
  const isReadOnly = useIsReadOnlyAccess();
  const {
    year,
    setYear,
    overview,
    isLoading,
    error,
    refresh,
    clearFilters,
    hasActiveFilters,
    filteredEntries,
    operadoras,
    formTarget,
    setFormTarget,
    detailEntry,
    setDetailEntryId,
    isSalesListOpen,
    setIsSalesListOpen,
    isMutating,
    busyInstallment,
    createEntry,
    updateEntry,
    removeEntry,
    toggleInstallment,
  } = useComissoesContext();

  const isFirstLoad = isLoading && !overview;
  const hasEntries = (overview?.entries.length ?? 0) > 0;
  const uncommissionedSales = useMemo(() => overview?.uncommissionedSales ?? [], [overview]);
  const members = useMemo(() => overview?.members ?? [], [overview]);
  const salesCount = overview?.uncommissionedSalesTotal ?? 0;

  return (
    <div className="flex flex-col gap-6 p-4 sm:p-6" data-page="comissoes">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Comissões</h1>
          <p className="text-sm text-muted-foreground">
            Quanto a corretora tem a receber por venda, parcela a parcela.
          </p>
        </div>
        <div className="flex w-full items-center gap-2 sm:w-auto">
          <Select value={String(year)} onValueChange={(value) => setYear(Number(value))}>
            <SelectTrigger className="h-11 w-28" aria-label="Ano da vigência">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {yearOptions(year).map((option) => (
                <SelectItem key={option} value={String(option)}>
                  {option}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <ReadOnlyActionGuard isReadOnly={isReadOnly} className="flex-1 sm:flex-none">
            <Button
              type="button"
              className="h-11 flex-1 sm:flex-none"
              onClick={() => setFormTarget({ mode: "create" })}
              disabled={!overview}
            >
              <Plus data-icon="inline-start" />
              Lançar comissão
            </Button>
          </ReadOnlyActionGuard>
        </div>
      </header>

      {error && !overview ? (
        <Alert variant="destructive">
          <AlertCircle />
          <AlertTitle>Não foi possível carregar as comissões</AlertTitle>
          <AlertDescription className="flex flex-col items-start gap-3">
            {error}
            <Button type="button" variant="outline" className="h-11" onClick={() => void refresh()}>
              Tentar de novo
            </Button>
          </AlertDescription>
        </Alert>
      ) : (
        <>
          <CommissionStatsStrip kpis={overview?.kpis ?? null} isLoading={isFirstLoad} />

          {salesCount > 0 ? (
            <button
              type="button"
              onClick={() => setIsSalesListOpen(true)}
              className="flex min-h-11 items-center justify-between gap-3 rounded-xl border border-semantic-warning-border bg-semantic-warning-surface px-4 py-3 text-left text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span>
                <span className="font-semibold">
                  {salesCount === 1 ? "1 venda do CRM" : `${salesCount} vendas do CRM`}
                </span>{" "}
                sem comissão lançada
              </span>
              <span className="flex shrink-0 items-center gap-1 font-medium">
                Lançar
                <ArrowRight className="size-4" aria-hidden />
              </span>
            </button>
          ) : null}

          <Tabs defaultValue="vendas" className="flex flex-col gap-2">
            <TabsList className="h-auto self-start">
              <TabsTrigger value="vendas" className="min-h-11 sm:min-h-8">Vendas</TabsTrigger>
              <TabsTrigger value="mensal" className="min-h-11 sm:min-h-8">Por mês</TabsTrigger>
            </TabsList>

            <TabsContent value="vendas" className="flex flex-col gap-4">
              {hasEntries ? <CommissionFiltersBar /> : null}
              {isFirstLoad ? (
                <TableSkeleton />
              ) : !hasEntries ? (
                <Empty className="min-h-72 border">
                  <EmptyHeader>
                    <EmptyMedia variant="icon">
                      <ReceiptText />
                    </EmptyMedia>
                    <EmptyTitle>Nenhuma comissão com vigência em {year}</EmptyTitle>
                    <EmptyDescription>
                      Venda finalizada no CRM aparece aqui para lançar. Você também pode lançar uma venda à mão.
                    </EmptyDescription>
                  </EmptyHeader>
                  <EmptyContent>
                    <ReadOnlyActionGuard isReadOnly={isReadOnly}>
                      <Button type="button" className="h-11" onClick={() => setFormTarget({ mode: "create" })}>
                        <Plus data-icon="inline-start" />
                        Lançar comissão
                      </Button>
                    </ReadOnlyActionGuard>
                  </EmptyContent>
                </Empty>
              ) : filteredEntries.length === 0 ? (
                <Empty className="min-h-56 border">
                  <EmptyHeader>
                    <EmptyMedia variant="icon">
                      <SearchX />
                    </EmptyMedia>
                    <EmptyTitle>Nenhuma comissão com esses filtros</EmptyTitle>
                  </EmptyHeader>
                  {hasActiveFilters ? (
                    <EmptyContent>
                      <Button type="button" variant="outline" className="h-11" onClick={clearFilters}>
                        Limpar filtros
                      </Button>
                    </EmptyContent>
                  ) : null}
                </Empty>
              ) : (
                <CommissionsTable entries={filteredEntries} onOpen={setDetailEntryId} />
              )}
            </TabsContent>

            <TabsContent value="mensal">
              {overview ? (
                <CommissionMonthlyTable rows={overview.monthly} currentMonthKey={overview.currentMonthKey} />
              ) : (
                <TableSkeleton />
              )}
            </TabsContent>
          </Tabs>
        </>
      )}

      <CommissionDetailSheet
        entry={detailEntry}
        busyInstallment={busyInstallment}
        isMutating={isMutating}
        isReadOnly={isReadOnly}
        onClose={() => setDetailEntryId(null)}
        onEdit={(entry) => {
          setDetailEntryId(null);
          setFormTarget({ mode: "edit", entry });
        }}
        onDelete={removeEntry}
        onToggleInstallment={toggleInstallment}
      />

      <UncommissionedSalesSheet
        open={isSalesListOpen}
        sales={uncommissionedSales}
        total={salesCount}
        isReadOnly={isReadOnly}
        onOpenChange={setIsSalesListOpen}
        onLaunch={(sale) => {
          setIsSalesListOpen(false);
          setFormTarget({ mode: "create", sale });
        }}
      />

      <CommissionFormSheet
        target={formTarget}
        members={members}
        operadoraSuggestions={operadoras}
        isSaving={isMutating}
        onClose={() => setFormTarget(null)}
        onCreate={createEntry}
        onUpdate={updateEntry}
      />
    </div>
  );
}
