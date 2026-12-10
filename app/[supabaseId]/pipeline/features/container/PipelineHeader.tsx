import { ReactNode } from "react";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { AvatarFallback, AvatarImage, AvatarRoot } from "@/components/smoothui/avatar";
import { Filter, Table2, User, Plus } from "lucide-react";
import usePipelineContext from "../context/PipelineHook";
import LeadImportButton from "@/app/[supabaseId]/components/LeadImportButton";
import { ReadOnlyActionGuard } from "@/app/[supabaseId]/components/ReadOnlyActionGuard";
import { useIsReadOnlyAccess } from "@/app/[supabaseId]/components/useIsReadOnlyAccess";
import { LeadsSingleFilter } from "@/app/[supabaseId]/components/leads-filters/LeadsSingleFilter";
import { LEAD_ORIGIN_FILTER_OPTIONS, parseLeadOriginFilter } from "@/lib/leads/origin-filter";

interface PipelineHeaderProps {
  title?: string;
  viewModeToggle?: ReactNode;
}

export default function PipelineHeader({
  title = "Pipeline de Leads",
  viewModeToggle,
}: PipelineHeaderProps) {
    const { 
        query, 
        setQuery, 
        periodStart, 
        setPeriodStart, 
        periodEnd, 
        setPeriodEnd, 
        assignedUser, 
        setAssignedUser, 
        onlyMeetingsHeld,
        setOnlyMeetingsHeld,
        originFilter,
        setOriginFilter,
        taskOwners,
        user,
        userLoading,
        allLeads,
        isLoading,
        openNewLeadDialog,
        refreshLeads
    } = usePipelineContext();
    const isReadOnlyAccess = useIsReadOnlyAccess();

    // Calcular total de leads
    const totalLeads = allLeads.length;

    return (
      <div className="flex flex-wrap items-center gap-2 mb-4">
        <Table2 className="size-5" />
        <h1 className="text-xl font-semibold">{title}</h1>
        
        {/* Informações do usuário e status */}
        {userLoading ? (
          <div className="ml-2 text-sm text-muted-foreground">Carregando usuário...</div>
        ) : user ? (
          <div className="ml-2 flex items-center gap-4 text-sm text-muted-foreground">
            <div className="flex items-center gap-2">
              <User className="size-4" />
              <span>{user.email} ({user.role})</span>
            </div>
            <div className="flex items-center gap-2">
              <span>•</span>
              <span>{isLoading ? 'Carregando...' : `${totalLeads} leads`}</span>
            </div>
          </div>
        ) : null}
        
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <div className="relative">
            <Filter className="pointer-events-none absolute left-2 top-2.5 size-4 opacity-70" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar por nome, ID ou data (dd/mm/aaaa)"
              className="pl-8 w-96"
            />
          </div>

          {/* Filtro por período */}
          <div className="flex items-center gap-2">
            <Input type="date" value={periodStart} onChange={(e) => setPeriodStart(e.target.value)} className="w-40" />
            <span className="text-sm text-muted-foreground">até</span>
            <Input type="date" value={periodEnd} onChange={(e) => setPeriodEnd(e.target.value)} className="w-40" />
          </div>

          {/* Filtro por responsável */}
          <Select value={assignedUser} onValueChange={setAssignedUser}>
            <SelectTrigger className="w-56">
              <SelectValue placeholder="Responsável" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Todos os responsáveis</SelectItem>
              {taskOwners.map((r) => (
                <SelectItem key={r.id} value={r.id}>
                  <div className="flex items-center gap-2">
                    <AvatarRoot className="size-6">
                      <AvatarImage src={r.avatarUrl || undefined} alt={r.name} />
                      <AvatarFallback className="text-xs">
                        {r.name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2)}
                      </AvatarFallback>
                    </AvatarRoot>
                    <span>{r.name}</span>
                  </div>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {/* Filtro por reuniões realizadas */}
          <Select
            value={onlyMeetingsHeld ? "held" : "all"}
            onValueChange={(value) => setOnlyMeetingsHeld(value === "held")}
          >
            <SelectTrigger className="w-56">
              <SelectValue placeholder="Reuniões" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todas as reuniões</SelectItem>
              <SelectItem value="held">Reuniões realizadas</SelectItem>
            </SelectContent>
          </Select>
          <LeadsSingleFilter
            title="Origem"
            options={[...LEAD_ORIGIN_FILTER_OPTIONS]}
            value={originFilter}
            onChange={(value) => setOriginFilter(parseLeadOriginFilter(value))}
          />

          <ReadOnlyActionGuard isReadOnly={isReadOnlyAccess} className="ml-2">
            <Button
              onClick={openNewLeadDialog}
              className="cursor-pointer max-lg:h-11"
            >
              <Plus className="mr-2 size-4" />
              Adicionar novo lead
            </Button>
          </ReadOnlyActionGuard>
          {viewModeToggle}
          <LeadImportButton onImportComplete={refreshLeads} />
        </div>
      </div>
    );
}
