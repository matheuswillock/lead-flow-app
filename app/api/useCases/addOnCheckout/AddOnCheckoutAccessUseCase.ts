import { Output } from "@/lib/output";
import type { IPendingActionRepository } from "@/app/api/infra/data/repositories/pendingAction/IPendingActionRepository";

/** `result` do Output: o motivo da negativa, para a rota escolher o status HTTP. */
export type AddOnCheckoutAccessDecision = "allowed" | "not_found" | "forbidden";

type AccessContextReader = Pick<IPendingActionRepository, "findCheckoutAccessContext">;

export const ADD_ON_CHECKOUT_NOT_FOUND_MESSAGE = "Ação pendente não encontrada";
export const ADD_ON_CHECKOUT_FORBIDDEN_MESSAGE = "Você não tem acesso a esta cobrança";

/**
 * Decide se a sessão pode ver ou pagar o checkout de uma ação pendente. A ação pertence ao master
 * da conta; o patrocinador e os gerentes (manager/backoffice) de um time desse master também agem
 * nela, porque são eles que criam o add-on e abrem o link a partir das telas logadas.
 */
export class AddOnCheckoutAccessUseCase {
  constructor(private readonly repository: AccessContextReader) {}

  async authorize(pendingActionId: string, supabaseId: string): Promise<Output> {
    const context = await this.repository.findCheckoutAccessContext(pendingActionId, supabaseId);
    if (!context) {
      return new Output(false, [], [ADD_ON_CHECKOUT_NOT_FOUND_MESSAGE], "not_found" satisfies AddOnCheckoutAccessDecision);
    }

    const isOwner = context.actorProfileId === context.masterId;
    const isSponsor = context.actorProfileId !== null && context.actorProfileId === context.sponsorMasterId;
    if (context.actorProfileId && (isOwner || isSponsor || context.isAccountManager)) {
      return new Output(true, [], [], "allowed" satisfies AddOnCheckoutAccessDecision);
    }

    return new Output(false, [], [ADD_ON_CHECKOUT_FORBIDDEN_MESSAGE], "forbidden" satisfies AddOnCheckoutAccessDecision);
  }
}
