import { toLeadDeleteOutcome, type LeadDeleteOutcome } from "@/lib/leads/lead-deletion-outcome";
import { API_CLIENT_BASE } from "@/lib/route-map";

export const LEAD_DELETE_FALLBACK_MESSAGE = "Não foi possível excluir o lead. Tente novamente.";

export type LeadDeleteScope = { leadId: string; supabaseId: string | null; teamId: string | null };

/** Única porta HTTP da exclusão de lead no app: a tela só recebe o desfecho. */
export const leadDeletionService = {
  async deleteLead(scope: LeadDeleteScope): Promise<LeadDeleteOutcome> {
    try {
      const response = await fetch(`${API_CLIENT_BASE}/leads/${scope.leadId}`, {
        method: "DELETE",
        headers: {
          ...(scope.supabaseId ? { "x-supabase-user-id": scope.supabaseId } : {}),
          ...(scope.teamId ? { "x-team-id": scope.teamId } : {}),
        },
      });
      const body = await response.json().catch(() => null);
      return toLeadDeleteOutcome(response.status, body, LEAD_DELETE_FALLBACK_MESSAGE);
    } catch (error) {
      console.error("[LeadDeletionService] Falha de rede ao excluir lead:", error);
      return { kind: "error", message: LEAD_DELETE_FALLBACK_MESSAGE };
    }
  },
};
