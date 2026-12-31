import { afterAll, describe, expect, it } from "bun:test";
import { DAY_MS, cleanupLeadDeletionFixtures, loadPrisma, makeScenario, readAuditForLead } from "./support";

/**
 * Autor e origem nas escritas de reunião, WhatsApp e cobrança (arquivo irmão de lead-audit-actor.integration.test.ts).
 * RED: antes da correção, a linha de auditoria sai sem autor (actorProfileId nulo) ou "unknown".
 *
 * Rodar: bun run test:integration:lead-deletion:local
 */
const prisma = await loadPrisma();

afterAll(() => cleanupLeadDeletionFixtures());

describe("autor e origem — reunião (MeetingRepository.upsertMeetingWithLeadTransition)", () => {
  it("gravar reunião dentro da transação registra o autor do contexto na linha do lead", async () => {
    const { MeetingRepository } = await import("@/app/api/infra/data/repositories/meeting/MeetingRepository");
    const scenario = await makeScenario("act-meeting");
    const meetingDate = new Date(Date.now() + 5 * DAY_MS);

    await prisma.$transaction((tx) =>
      new MeetingRepository().upsertMeetingWithLeadTransition(tx, {
        scheduleId: scenario.scheduleId,
        leadId: scenario.leadId,
        meetingDate,
        meetingTitle: "Reunião de teste",
        meetingNotes: "notas",
        meetingLink: null,
        meetingType: "online",
        closerId: scenario.manager.id,
        inviteDispatchStatus: "sent_google" as never,
        inviteDispatchFallbackUsed: false,
        inviteDispatchLastAttemptAt: new Date(),
        inviteDispatchLastError: null,
        inviteDispatchLastPayload: { provider: "test" },
        existingSchedule: null,
        transitionStatusToScheduled: true,
        statusChangeActivity: null,
        audit: { actorProfileId: scenario.manager.id, source: "app" },
      } as never),
    );

    const rows = (await readAuditForLead(scenario.leadId)).filter(
      (row) => row.after !== null && "meetingTitle" in row.after,
    );
    expect(rows.length).toBeGreaterThan(0);
    expect(rows[rows.length - 1]?.actorProfileId).toBe(scenario.manager.id);
    expect(rows[rows.length - 1]?.metadata?.source).toBe("app");
  });
});
