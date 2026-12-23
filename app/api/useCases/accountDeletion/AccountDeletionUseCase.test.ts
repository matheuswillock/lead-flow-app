import { beforeEach, describe, expect, it, mock } from "bun:test";
import type {
  AccountForDeletion,
  IAccountDeletionRepository,
  SoftDeleteAccountOptions,
} from "@/app/api/infra/data/repositories/accountDeletion/IAccountDeletionRepository";
import {
  AccountDeletionUseCase,
  type IAccountAuthUsers,
  type IAccountPasswordChecker,
  type IAccountSubscriptionCanceller,
  type PasswordCheckResult,
} from "./AccountDeletionUseCase";

const MASTER: AccountForDeletion = {
  profileId: "master-1",
  email: "master@example.com",
  isMaster: true,
  subscriptionAsaasIds: ["sub-master", null],
  authUserIds: ["sup-master", "sup-operator-1"],
};

const OPERATOR: AccountForDeletion = {
  profileId: "operator-1",
  email: "operator@example.com",
  isMaster: false,
  subscriptionAsaasIds: [],
  authUserIds: ["sup-operator-1"],
};

/**
 * Repositório falso que simula a transação: `beforeCommit` roda antes do commit; se lançar, nada é
 * gravado (como o Prisma faz com uma transação interativa).
 */
function buildRepository(account: AccountForDeletion | null, options: { persistError?: Error } = {}) {
  const state = { committed: false };
  const repository = {
    findAccountForDeletion: mock(async (_supabaseId: string) => account),
    softDeleteAccount: mock(async (_input: { profileId: string; actorProfileId: string }, opts: SoftDeleteAccountOptions) => {
      if (options.persistError) throw options.persistError;
      await opts?.beforeCommit?.();
      state.committed = true;
    }),
  };
  return { repository, state };
}

function build(
  account: AccountForDeletion | null,
  overrides: {
    password?: PasswordCheckResult;
    cancelError?: (subscriptionId: string) => Error | null;
    authError?: (supabaseId: string) => Error | null;
    persistError?: Error;
    photoError?: (supabaseId: string) => Error | null;
  } = {},
) {
  const { repository, state } = buildRepository(account, { persistError: overrides.persistError });
  const passwords = {
    check: mock(async (_email: string, _password: string) => overrides.password ?? ("valid" as PasswordCheckResult)),
  };
  const subscriptions = {
    cancel: mock(async (subscriptionId: string) => {
      const error = overrides.cancelError?.(subscriptionId);
      if (error) throw error;
    }),
  };
  const authUsers = {
    remove: mock(async (supabaseId: string) => {
      const error = overrides.authError?.(supabaseId);
      if (error) throw error;
    }),
  };
  const photos = {
    removeAll: mock(async (supabaseId: string) => {
      if (!state.committed) throw new Error("foto apagada antes do commit");
      const error = overrides.photoError?.(supabaseId);
      if (error) throw error;
    }),
  };
  const useCase = new AccountDeletionUseCase(
    repository as unknown as IAccountDeletionRepository,
    passwords as unknown as IAccountPasswordChecker,
    subscriptions as unknown as IAccountSubscriptionCanceller,
    authUsers as unknown as IAccountAuthUsers,
    photos,
  );
  return { useCase, repository, passwords, subscriptions, authUsers, photos, state };
}

const codeOf = (output: { result: unknown }) => (output.result as { code?: string } | null)?.code;

beforeEach(() => {
  mock.restore();
});

describe("AccountDeletionUseCase.deleteAccount — foto de perfil", () => {
  it("apaga as fotos do master e dos operadores depois do commit", async () => {
    const { useCase, photos } = build(MASTER);

    const output = await useCase.deleteAccount({ supabaseId: "sup-master", password: "senha" });

    expect(output.isValid).toBe(true);
    expect(photos.removeAll.mock.calls.map(([id]) => id)).toEqual(["sup-master", "sup-operator-1"]);
  });

  it("falha em uma foto não desfaz a exclusão e não impede as demais", async () => {
    const { useCase, photos } = build(MASTER, {
      photoError: (id) => (id === "sup-master" ? new Error("storage fora") : null),
    });

    const output = await useCase.deleteAccount({ supabaseId: "sup-master", password: "senha" });

    expect(output.isValid).toBe(true);
    expect(photos.removeAll).toHaveBeenCalledTimes(2);
  });

  it("exclusão desfeita: nenhuma foto é apagada", async () => {
    const { useCase, photos } = build(MASTER, { authError: () => new Error("auth fora") });

    await useCase.deleteAccount({ supabaseId: "sup-master", password: "senha" });

    expect(photos.removeAll).not.toHaveBeenCalled();
  });
});

describe("AccountDeletionUseCase.deleteAccount — validações", () => {
  it("sem senha: recusa antes de tocar em qualquer dado", async () => {
    const { useCase, repository, subscriptions } = build(MASTER);

    const output = await useCase.deleteAccount({ supabaseId: "sup-master", password: "" });

    expect(output.isValid).toBe(false);
    expect(codeOf(output)).toBe("missing_password");
    expect(repository.findAccountForDeletion).not.toHaveBeenCalled();
    expect(subscriptions.cancel).not.toHaveBeenCalled();
  });

  it("conta inexistente ou já excluída: not_found, sem escrita", async () => {
    const { useCase, repository } = build(null);

    const output = await useCase.deleteAccount({ supabaseId: "sup-x", password: "senha" });

    expect(codeOf(output)).toBe("not_found");
    expect(repository.softDeleteAccount).not.toHaveBeenCalled();
  });

  it("senha incorreta: invalid_password, sem cancelar assinatura nem excluir", async () => {
    const { useCase, subscriptions, repository } = build(MASTER, { password: "invalid" });

    const output = await useCase.deleteAccount({ supabaseId: "sup-master", password: "errada" });

    expect(codeOf(output)).toBe("invalid_password");
    expect(subscriptions.cancel).not.toHaveBeenCalled();
    expect(repository.softDeleteAccount).not.toHaveBeenCalled();
  });

  it("Auth de senha indisponível: server_config", async () => {
    const { useCase } = build(MASTER, { password: "unavailable" });

    const output = await useCase.deleteAccount({ supabaseId: "sup-master", password: "senha" });

    expect(codeOf(output)).toBe("server_config");
  });
});

describe("AccountDeletionUseCase.deleteAccount — assinaturas", () => {
  it("cancela as assinaturas do master e dos operadores, sem marcadores de adesão nem duplicadas", async () => {
    const account: AccountForDeletion = {
      ...MASTER,
      subscriptionAsaasIds: ["sub-1", "  sub-1  ", "backoffice-adhesion-123", null, "sub-2"],
    };
    const { useCase, subscriptions } = build(account);

    await useCase.deleteAccount({ supabaseId: "sup-master", password: "senha" });

    expect(subscriptions.cancel.mock.calls.map(([id]) => id)).toEqual(["sub-1", "sub-2"]);
  });

  it("erro de cancelamento que não é idempotente: subscription_cancel_failed, nada é excluído", async () => {
    const { useCase, repository, authUsers } = build(MASTER, {
      cancelError: () => new Error("Erro na API Asaas: 500"),
    });

    const output = await useCase.deleteAccount({ supabaseId: "sup-master", password: "senha" });

    expect(codeOf(output)).toBe("subscription_cancel_failed");
    expect(repository.softDeleteAccount).not.toHaveBeenCalled();
    expect(authUsers.remove).not.toHaveBeenCalled();
  });

  it("assinatura já cancelada no Asaas é tratada como sucesso (idempotente)", async () => {
    const { useCase, state } = build(MASTER, {
      cancelError: () => new Error("Erro na API Asaas: 404 não encontrado"),
    });

    const output = await useCase.deleteAccount({ supabaseId: "sup-master", password: "senha" });

    expect(output.isValid).toBe(true);
    expect(state.committed).toBe(true);
  });
});

describe("AccountDeletionUseCase.deleteAccount — ordem e atomicidade", () => {
  it("operador exclui a própria conta: o autor é o próprio operador", async () => {
    const { useCase, repository } = build(OPERATOR);

    const output = await useCase.deleteAccount({ supabaseId: "sup-operator-1", password: "senha" });

    expect(output.isValid).toBe(true);
    expect(repository.softDeleteAccount).toHaveBeenCalledWith(
      { profileId: "operator-1", actorProfileId: "operator-1" },
      expect.any(Object),
    );
  });

  it("sucesso: remove o login do master e dos operadores dentro da transação, antes do commit", async () => {
    const { useCase, authUsers, state } = build(MASTER);
    const order: string[] = [];
    authUsers.remove.mockImplementation(async (id: string) => {
      order.push(`auth:${id}:committed=${state.committed}`);
    });

    const output = await useCase.deleteAccount({ supabaseId: "sup-master", password: "senha" });

    expect(output.isValid).toBe(true);
    expect(state.committed).toBe(true);
    expect(order).toEqual(["auth:sup-operator-1:committed=false", "auth:sup-master:committed=false"]);
  });

  it("falha ao remover o login: auth_removal_failed e a transação não é commitada (nada fica pela metade)", async () => {
    const { useCase, state } = build(MASTER, {
      authError: (id) => (id === "sup-operator-1" ? new Error("Auth indisponível") : null),
    });

    const output = await useCase.deleteAccount({ supabaseId: "sup-master", password: "senha" });

    expect(output.isValid).toBe(false);
    expect(codeOf(output)).toBe("auth_removal_failed");
    expect(state.committed).toBe(false);
  });

  it("falha em um operador preserva o login do master, que repete a exclusão até o fim", async () => {
    const failing = new Set(["sup-operator-1"]);
    const { useCase, authUsers, state } = build(MASTER, {
      authError: (id) => (failing.has(id) ? new Error("Auth indisponível") : null),
    });

    const first = await useCase.deleteAccount({ supabaseId: "sup-master", password: "senha" });
    expect(codeOf(first)).toBe("auth_removal_failed");
    expect(authUsers.remove.mock.calls.map(([id]) => id)).not.toContain("sup-master");

    failing.clear();
    const second = await useCase.deleteAccount({ supabaseId: "sup-master", password: "senha" });
    expect(second.isValid).toBe(true);
    expect(state.committed).toBe(true);
  });

  it("falha no banco: persistence_failed, sem resposta de sucesso", async () => {
    const { useCase } = build(MASTER, { persistError: new Error("deadlock") });

    const output = await useCase.deleteAccount({ supabaseId: "sup-master", password: "senha" });

    expect(output.isValid).toBe(false);
    expect(codeOf(output)).toBe("persistence_failed");
  });
});
