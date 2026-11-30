import { describe, expect, it } from "bun:test";
import type { PendingActionCheckoutAccessContext } from "@/app/api/infra/data/repositories/pendingAction/IPendingActionRepository";
import { AddOnCheckoutAccessUseCase } from "./AddOnCheckoutAccessUseCase";

const MASTER = "master-profile";

function useCaseWith(context: PendingActionCheckoutAccessContext | null) {
  return new AddOnCheckoutAccessUseCase({ findCheckoutAccessContext: async () => context });
}

const base: PendingActionCheckoutAccessContext = {
  masterId: MASTER,
  sponsorMasterId: null,
  actorProfileId: "someone",
};

describe("AddOnCheckoutAccessUseCase", () => {
  it("ação inexistente -> not_found", async () => {
    expect((await useCaseWith(null).authorize("pa", "sb")).result).toBe("not_found");
  });

  it("sessão sem perfil ativo -> forbidden", async () => {
    expect((await useCaseWith({ ...base, actorProfileId: null }).authorize("pa", "sb")).result).toBe("forbidden");
  });

  it("master dono da ação -> allowed", async () => {
    expect((await useCaseWith({ ...base, actorProfileId: MASTER }).authorize("pa", "sb")).result).toBe("allowed");
  });

  it("gerente do master (delegado que criou o add-on) não paga: só o master -> forbidden", async () => {
    const decision = await useCaseWith({ ...base, actorProfileId: "gerente-delegado" }).authorize("pa", "sb");
    expect(decision.result).toBe("forbidden");
    expect(decision.isValid).toBe(false);
  });

  it("master patrocinador da conta -> allowed", async () => {
    const context = { ...base, sponsorMasterId: "sponsor", actorProfileId: "sponsor" };
    expect((await useCaseWith(context).authorize("pa", "sb")).result).toBe("allowed");
  });

  it("usuário de outra conta -> forbidden", async () => {
    expect((await useCaseWith(base).authorize("pa", "sb")).result).toBe("forbidden");
  });
});
