import { afterAll, beforeAll, describe, expect, it } from "bun:test"
import { randomUUID } from "node:crypto"
import { prisma } from "@/app/api/infra/data/prisma"
import { WhatsAppStudioRepository } from "./WhatsAppStudioRepository"

/**
 * Vínculo N:N conversa ↔ leads contra o Postgres real: a invariante "leadId preenchido
 * ⇒ existe a linha em whatsapp_studio_conversation_leads", o trigger de donos restrito
 * ao lead principal e a promoção do principal ao desvincular.
 *
 *   WHATSAPP_STUDIO_INTEGRATION_TEST=1 DATABASE_URL=<postgres do stack> \
 *     bun test --isolate app/api/infra/data/repositories/whatsappStudio/WhatsAppStudioRepository.leadLinks.integration.test.ts
 */
const RUN_INTEGRATION =
  process.env.WHATSAPP_STUDIO_INTEGRATION_TEST === "1" && Boolean(process.env.DATABASE_URL)

describe.skipIf(!RUN_INTEGRATION)("WhatsAppStudioRepository — vínculos de lead × Postgres", () => {
  const repository = new WhatsAppStudioRepository()
  const profileIds: string[] = []
  const teamIds: string[] = []

  let masterId = ""
  let sdrA = ""
  let sdrB = ""
  let teamId = ""
  let connectionId = ""

  async function createProfile(label: string): Promise<string> {
    const profile = await prisma.profile.create({
      data: {
        supabaseId: randomUUID(),
        email: `wa.links.${label}.${randomUUID()}@example.com`,
        fullName: `WA ${label}`,
        isMaster: false,
        role: "operator",
        hasPermanentSubscription: false,
        subscriptionStatus: "active",
      },
      select: { id: true },
    })
    profileIds.push(profile.id)
    return profile.id
  }

  async function createLead(name: string, assignedTo: string | null = null): Promise<string> {
    const lead = await prisma.lead.create({
      data: {
        manager: { connect: { id: masterId } },
        team: { connect: { id: teamId } },
        creator: { connect: { id: masterId } },
        updater: { connect: { id: masterId } },
        leadCode: `WA-${randomUUID().slice(0, 8)}`,
        name,
        phone: "5511988887777",
        ...(assignedTo ? { assignee: { connect: { id: assignedTo } } } : {}),
      },
      select: { id: true },
    })
    return lead.id
  }

  async function linkedLeadIds(conversationId: string): Promise<string[]> {
    const rows = await prisma.whatsAppStudioConversationLead.findMany({
      where: { conversationId },
      select: { leadId: true },
    })
    return rows.map((row) => row.leadId).sort()
  }

  beforeAll(async () => {
    masterId = await createProfile("master")
    sdrA = await createProfile("sdr-a")
    sdrB = await createProfile("sdr-b")
    const team = await prisma.team.create({
      data: { name: `WA Links ${randomUUID().slice(0, 8)}`, masterId },
      select: { id: true },
    })
    teamId = team.id
    teamIds.push(team.id)
    const connection = await prisma.teamWhatsAppConnection.create({
      data: {
        teamId,
        sessionId: `team-${teamId}`,
        webhookToken: randomUUID(),
        status: "connected",
        isEnabled: true,
        createdByProfileId: masterId,
      },
      select: { id: true },
    })
    connectionId = connection.id
  })

  afterAll(async () => {
    await prisma.team.deleteMany({ where: { id: { in: teamIds } } })
    await prisma.profile.deleteMany({ where: { id: { in: profileIds } } })
    await prisma.$disconnect()
  })

  it("createConversation com lead grava também o vínculo", async () => {
    const leadId = await createLead("Lead criar")
    const conversation = await repository.createConversation({
      teamId,
      connectionId,
      leadId,
      sdrProfileId: null,
      closerProfileId: null,
      contactPhone: `55119${randomUUID().replace(/\D/g, "").slice(0, 8)}`,
      contactName: "Contato criar",
      contactAvatarUrl: null,
    })

    expect(await linkedLeadIds(conversation.id)).toEqual([leadId])
    expect(conversation.leadLinks.map(({ lead }) => lead.id)).toEqual([leadId])
  })

  it("conversa criada pelo webhook com auto-match grava também o vínculo", async () => {
    const leadId = await createLead("Lead webhook")
    const created = await repository.upsertConversationFromWebhook({
      teamId,
      connectionId,
      leadId,
      sdrProfileId: null,
      closerProfileId: null,
      contactPhone: `55119${randomUUID().replace(/\D/g, "").slice(0, 8)}`,
      contactJid: null,
      contactName: "Contato webhook",
      lastMessagePreview: "Oi",
      lastMessageAt: new Date(),
      incrementUnread: true,
    })

    expect(await linkedLeadIds(created.id)).toEqual([leadId])
  })

  it("dono de lead secundário não muda os donos da conversa; o do principal muda", async () => {
    const primary = await createLead("Principal")
    const secondary = await createLead("Secundário")
    const conversation = await repository.createConversation({
      teamId,
      connectionId,
      leadId: primary,
      sdrProfileId: null,
      closerProfileId: null,
      contactPhone: `55119${randomUUID().replace(/\D/g, "").slice(0, 8)}`,
      contactName: "Contato donos",
      contactAvatarUrl: null,
    })
    await repository.addConversationLeadLink({ conversationId: conversation.id, teamId, leadId: secondary })

    await prisma.lead.update({ where: { id: secondary }, data: { assignedTo: sdrB } })
    const afterSecondary = await prisma.whatsAppStudioConversation.findUniqueOrThrow({
      where: { id: conversation.id },
      select: { sdrProfileId: true },
    })
    expect(afterSecondary.sdrProfileId).toBeNull()

    await prisma.lead.update({ where: { id: primary }, data: { assignedTo: sdrA } })
    const afterPrimary = await prisma.whatsAppStudioConversation.findUniqueOrThrow({
      where: { id: conversation.id },
      select: { sdrProfileId: true },
    })
    expect(afterPrimary.sdrProfileId).toBe(sdrA)
  })

  it("desvincular o principal promove o restante e adota os donos dele", async () => {
    const primary = await createLead("Principal sai", sdrA)
    const remaining = await createLead("Fica", sdrB)
    const conversation = await repository.createConversation({
      teamId,
      connectionId,
      leadId: primary,
      sdrProfileId: sdrA,
      closerProfileId: null,
      contactPhone: `55119${randomUUID().replace(/\D/g, "").slice(0, 8)}`,
      contactName: "Contato promoção",
      contactAvatarUrl: null,
    })
    await repository.addConversationLeadLink({ conversationId: conversation.id, teamId, leadId: remaining })

    const updated = await repository.unlinkConversationLead({ conversationId: conversation.id, leadId: primary })

    expect(updated.leadId).toBe(remaining)
    expect(updated.sdrProfileId).toBe(sdrB)
    expect(await linkedLeadIds(conversation.id)).toEqual([remaining])
  })
})
