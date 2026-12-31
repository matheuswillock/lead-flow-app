import { beforeEach, describe, expect, it, mock } from "bun:test"
import { prismaModuleMock, registerPrismaModuleMock } from "@/test/support/prisma-module-mock"

registerPrismaModuleMock()

const paymentFindFirst = mock(async () => null as Record<string, unknown> | null)
const paymentUpdate = mock(async (args: { data: Record<string, unknown> }) => ({
  id: "pay-1",
  accountId: "master-1",
  revokedProfileIds: ["op-1"],
  ...args.data,
}))
const leadFindMany = mock(async () => [] as Record<string, unknown>[])
const leadUpdateMany = mock(async () => ({ count: 0 }))
const taskAssigneeDeleteMany = mock(async () => ({ count: 0 }))
const eligibleCloserDeleteMany = mock(async () => ({ count: 0 }))
const reminderFindMany = mock(async () => [] as Record<string, unknown>[])
const reminderUpdate = mock(async () => ({}))
const teamFindMany = mock(async () => [{ id: "team-1" }] as Record<string, unknown>[])
const teamMemberDeleteMany = mock(async () => ({ count: 1 }))
const profileFindMany = mock(async () => [] as Record<string, unknown>[])
const profileFindUnique = mock(async () => ({
  subscriptionNextDueDate: new Date("2026-11-01T03:00:00.000Z"),
  subscriptionCycle: "monthly",
  hasUnlimitedUsers: false,
  functions: [],
  activeTeamId: "team-1",
  subscription: null,
  userTypeAssignment: null,
}) as Record<string, unknown>)
const profileUpdate = mock(async () => ({}))
const profileSubscriptionUpdateMany = mock(async () => ({ count: 1 }))

/** Quem confirma a renovação sem usuário autenticado (webhook do provedor). */
const WEBHOOK_AUDIT = { actorProfileId: null, source: "webhook" as const }

const transaction = {
  $queryRaw: mock(async () => []),
  billingGracePayment: { findFirst: paymentFindFirst, update: paymentUpdate },
  profile: { findUnique: profileFindUnique, findMany: profileFindMany, update: profileUpdate },
  profileSubscription: { updateMany: profileSubscriptionUpdateMany },
  subscriptionChangeLog: { create: mock(async () => ({})) },
  team: { findMany: teamFindMany },
  teamMember: { deleteMany: teamMemberDeleteMany },
  lead: { findMany: leadFindMany, updateMany: leadUpdateMany },
  taskAssignee: { deleteMany: taskAssigneeDeleteMany },
  publicFormEligibleCloser: { deleteMany: eligibleCloserDeleteMany },
  leadFollowUpReminder: { findMany: reminderFindMany, update: reminderUpdate },
}

prismaModuleMock.$transaction = mock(async (callback: (tx: unknown) => Promise<unknown>) => callback(transaction))

const { BillingGracePaymentRepository } = await import("./BillingGracePaymentRepository")

function confirmedPayment(revokedProfileIds: string[]) {
  return {
    id: "pay-1",
    status: "confirmed",
    accountId: "master-1",
    cycle: "monthly",
    revokedProfileIds,
    revokedTeamIds: [],
    addedTeamNames: [],
    addedUsers: [],
  }
}

describe("BillingGracePaymentRepository.completeAndRestoreAccess (revogação)", () => {
  beforeEach(() => {
    for (const fn of [
      leadFindMany,
      leadUpdateMany,
      taskAssigneeDeleteMany,
      eligibleCloserDeleteMany,
      reminderFindMany,
      reminderUpdate,
      teamMemberDeleteMany,
      paymentUpdate,
    ]) {
      fn.mockClear()
    }
    paymentFindFirst.mockImplementation(async () => confirmedPayment(["op-1"]))
    leadFindMany.mockImplementation(async () => [
      { id: "lead-1", leadCode: "L1", name: "Cliente A", status: "contacted", teamId: "team-1" },
    ])
    reminderFindMany.mockImplementation(async () => [])
  })

  it("solta responsável e closer dos leads da conta, sem apagar o lead", async () => {
    await new BillingGracePaymentRepository().completeAndRestoreAccess("pay-1", WEBHOOK_AUDIT)

    expect(leadUpdateMany).toHaveBeenCalledWith({
      where: { managerId: "master-1", deletedAt: null, assignedTo: { in: ["op-1"] } },
      data: { assignedTo: null },
    })
    expect(leadUpdateMany).toHaveBeenCalledWith({
      where: { managerId: "master-1", deletedAt: null, closerId: { in: ["op-1"] } },
      data: { closerId: null },
    })
  })

  it("remove tarefas atribuídas e elegibilidade de formulário público do usuário revogado", async () => {
    await new BillingGracePaymentRepository().completeAndRestoreAccess("pay-1", WEBHOOK_AUDIT)

    expect(taskAssigneeDeleteMany).toHaveBeenCalledWith({
      where: { profileId: { in: ["op-1"] }, task: { lead: { managerId: "master-1" } } },
    })
    expect(eligibleCloserDeleteMany).toHaveBeenCalledWith({
      where: { profileId: { in: ["op-1"] }, form: { teamId: { in: ["team-1"] } } },
    })
  })

  it("devolve os leads soltos para o aviso, com o time de cada um", async () => {
    const completed = await new BillingGracePaymentRepository().completeAndRestoreAccess("pay-1", WEBHOOK_AUDIT)

    expect(completed?.releasedLeads).toEqual([
      { id: "lead-1", leadCode: "L1", name: "Cliente A", status: "contacted", teamId: "team-1" },
    ])
  })

  it("lembrete pendente do usuário revogado passa para o master; o já processado mantém o dono", async () => {
    reminderFindMany.mockImplementation(async () => [
      { id: "rem-pending", ownerProfileId: "op-1", notifyProfileIds: ["op-1", "mgr-1"], processedAt: null },
      { id: "rem-done", ownerProfileId: "op-1", notifyProfileIds: [], processedAt: new Date() },
    ])

    await new BillingGracePaymentRepository().completeAndRestoreAccess("pay-1", WEBHOOK_AUDIT)

    expect(reminderUpdate).toHaveBeenCalledWith({
      where: { id: "rem-pending" },
      data: { ownerProfileId: "master-1", notifyProfileIds: ["mgr-1"] },
    })
    expect(reminderUpdate).toHaveBeenCalledWith({
      where: { id: "rem-done" },
      data: { ownerProfileId: "op-1", notifyProfileIds: [] },
    })
  })

  it("sem usuário revogado não toca em leads, tarefas nem lembretes", async () => {
    paymentFindFirst.mockImplementation(async () => confirmedPayment([]))

    const completed = await new BillingGracePaymentRepository().completeAndRestoreAccess("pay-1", WEBHOOK_AUDIT)

    expect(leadUpdateMany).not.toHaveBeenCalled()
    expect(taskAssigneeDeleteMany).not.toHaveBeenCalled()
    expect(completed?.releasedLeads).toEqual([])
  })

  it("renovação já concluída devolve null e não solta nada de novo", async () => {
    paymentFindFirst.mockImplementation(async () => null)

    const completed = await new BillingGracePaymentRepository().completeAndRestoreAccess("pay-1", WEBHOOK_AUDIT)

    expect(completed).toBeNull()
    expect(leadUpdateMany).not.toHaveBeenCalled()
  })
})
