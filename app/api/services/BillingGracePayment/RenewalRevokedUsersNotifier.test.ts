import { describe, expect, it, mock } from "bun:test"
import {
  RenewalRevokedUsersNotifier,
  type RenewalRevokedUsersNotifierDeps,
} from "./RenewalRevokedUsersNotifier"
import type { RevokedLeadRelease } from "@/app/api/infra/data/repositories/billingGracePayment/IBillingGracePaymentRepository"

const revokedProfile = { id: "op-1", email: "op1@corretora.com.br", fullName: "Operador Um" }
const revokedNoName = { id: "op-2", email: "op2@corretora.com.br", fullName: null }

function lead(overrides: Partial<RevokedLeadRelease> = {}): RevokedLeadRelease {
  return { id: "lead-1", leadCode: "L1", name: "Cliente A", status: "contacted", teamId: "team-1", ...overrides }
}

function makeNotifier(options: {
  profiles?: Array<{ id: string; email: string; fullName: string | null }>
  recipients?: string[]
  sendFails?: boolean
  findProfilesFails?: boolean
} = {}) {
  const sendRenewalAccessRemovedEmail = mock(async () => {
    if (options.sendFails) throw new Error("smtp down")
    return { ok: true }
  })
  const createLeadOrphanNotifications = mock(async (rows: unknown[]) => ({ count: rows.length }))
  const invalidate = mock(() => {})
  const deps: RenewalRevokedUsersNotifierDeps = {
    profiles: {
      findProfilesForRenewalNotice: mock(async () => {
        if (options.findProfilesFails) throw new Error("db down")
        return options.profiles ?? [revokedProfile]
      }),
    },
    removal: {
      findRedistributionRecipientIds: mock(async () => options.recipients ?? ["master-1", "manager-1", "op-1"]),
      createLeadOrphanNotifications,
    },
    email: { sendRenewalAccessRemovedEmail },
    invalidate,
  }
  return { notifier: new RenewalRevokedUsersNotifier(deps), sendRenewalAccessRemovedEmail, createLeadOrphanNotifications, invalidate }
}

describe("RenewalRevokedUsersNotifier", () => {
  it("não faz nada quando nenhum usuário foi revogado", async () => {
    const { notifier, sendRenewalAccessRemovedEmail, createLeadOrphanNotifications } = makeNotifier()
    await notifier.notify({ revokedProfileIds: [], releasedLeads: [lead()] })
    expect(sendRenewalAccessRemovedEmail).not.toHaveBeenCalled()
    expect(createLeadOrphanNotifications).not.toHaveBeenCalled()
  })

  it("envia um e-mail de acesso removido para cada usuário revogado", async () => {
    const { notifier, sendRenewalAccessRemovedEmail } = makeNotifier({
      profiles: [revokedProfile, revokedNoName],
    })
    await notifier.notify({ revokedProfileIds: ["op-1", "op-2"], releasedLeads: [] })
    expect(sendRenewalAccessRemovedEmail).toHaveBeenCalledTimes(2)
    expect(sendRenewalAccessRemovedEmail).toHaveBeenCalledWith({
      userName: "Operador Um",
      userEmail: "op1@corretora.com.br",
    })
    // Sem nome completo, o e-mail é usado como saudação.
    expect(sendRenewalAccessRemovedEmail).toHaveBeenCalledWith({
      userName: "op2@corretora.com.br",
      userEmail: "op2@corretora.com.br",
    })
  })

  it("avisa master e gestores de cada lead aberto solto, sem notificar o revogado", async () => {
    const { notifier, createLeadOrphanNotifications, invalidate } = makeNotifier()
    await notifier.notify({
      revokedProfileIds: ["op-1"],
      releasedLeads: [lead({ id: "lead-open", status: "contacted" })],
    })
    const rows = createLeadOrphanNotifications.mock.calls[0]?.[0] as Array<{
      recipientProfileId: string
      type: string
      metadata: Record<string, string | null>
    }>
    expect(rows.map((row) => row.recipientProfileId).sort()).toEqual(["manager-1", "master-1"])
    expect(rows.every((row) => row.type === "LEAD_ORPHANED")).toBe(true)
    expect(rows[0]?.metadata.reason).toBe("renewal_revoked")
    expect(invalidate).toHaveBeenCalledWith({ recipientProfileIds: ["master-1", "manager-1"] })
  })

  it("não avisa sobre leads encerrados", async () => {
    const { notifier, createLeadOrphanNotifications } = makeNotifier()
    await notifier.notify({
      revokedProfileIds: ["op-1"],
      releasedLeads: [lead({ id: "lead-won", status: "contract_finalized" })],
    })
    expect(createLeadOrphanNotifications).not.toHaveBeenCalled()
  })

  it("falha no e-mail não impede os avisos internos", async () => {
    const { notifier, createLeadOrphanNotifications } = makeNotifier({ sendFails: true })
    await notifier.notify({
      revokedProfileIds: ["op-1"],
      releasedLeads: [lead()],
    })
    expect(createLeadOrphanNotifications).toHaveBeenCalledTimes(1)
  })

  it("falha ao buscar os contatos não derruba o notify", async () => {
    const { notifier, createLeadOrphanNotifications } = makeNotifier({ findProfilesFails: true })
    await expect(
      notifier.notify({ revokedProfileIds: ["op-1"], releasedLeads: [lead()] }),
    ).resolves.toBeUndefined()
    expect(createLeadOrphanNotifications).toHaveBeenCalledTimes(1)
  })
})
