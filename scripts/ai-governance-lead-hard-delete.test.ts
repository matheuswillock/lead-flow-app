import { describe, expect, it } from "bun:test"
import { findLeadHardDeleteViolations } from "./ai-governance"

describe("findLeadHardDeleteViolations", () => {
  it("reprova delete e deleteMany de lead em qualquer client (prisma, tx, this.db)", () => {
    const source = [
      "await prisma.lead.delete({ where: { id } })",
      "await tx.lead.deleteMany({ where: { teamId } })",
      "await this.db.lead.delete({ where: { id } })",
      "await prisma.backofficeLead.delete({ where: { id } })",
      "await tx.backofficeLead.deleteMany({ where: { id: { in: ids } } })",
    ].join("\n")

    expect(findLeadHardDeleteViolations("app/api/services/x.ts", source)).toEqual([
      "app/api/services/x.ts:1",
      "app/api/services/x.ts:2",
      "app/api/services/x.ts:3",
      "app/api/services/x.ts:4",
      "app/api/services/x.ts:5",
    ])
  })

  it("reprova DELETE FROM nas duas tabelas de lead em SQL puro", () => {
    const source = [
      'await tx.$executeRawUnsafe("DELETE FROM corretor_studio_leads WHERE id = $1::uuid", id)',
      "await tx.$executeRaw`DELETE FROM backoffice_leads WHERE id = ANY(${ids}::uuid[])`",
      'await tx.$executeRawUnsafe(`delete from "corretor_studio_leads" where id = $1`, id)',
    ].join("\n")

    expect(findLeadHardDeleteViolations("lib/leads/x.ts", source)).toEqual([
      "lib/leads/x.ts:1",
      "lib/leads/x.ts:2",
      "lib/leads/x.ts:3",
    ])
  })

  it("não reprova modelos filhos, atualização nem DELETE de outras tabelas", () => {
    const source = [
      "await prisma.leadActivity.delete({ where: { id } })",
      "await prisma.leadsSchedule.deleteMany({ where: { leadId } })",
      "await prisma.leadFinalized.delete({ where: { id } })",
      "await prisma.lead.update({ where: { id }, data: { deletedAt: now } })",
      "await prisma.lead.updateMany({ where: { teamId }, data: { status } })",
      "await prisma.leadDocumentRequest.delete({ where: { id } })",
      "await tx.$executeRaw`DELETE FROM corretor_studio_lead_attachments WHERE id = ${id}`",
    ].join("\n")

    expect(findLeadHardDeleteViolations("app/api/services/x.ts", source)).toEqual([])
  })

  it("ignora comentários que citam a regra", () => {
    const source = [
      "// nunca use prisma.lead.delete aqui",
      "/* DELETE FROM corretor_studio_leads */",
      " * lead.deleteMany(...) é proibido",
    ].join("\n")

    expect(findLeadHardDeleteViolations("lib/x.ts", source)).toEqual([])
  })

  it("não acusa a própria extensão de lixeira, que é a única dona da regra", () => {
    const source = "throw new Error(); // prisma.lead.delete(...)\nawait prisma.lead.delete({ where: { id } })"

    expect(
      findLeadHardDeleteViolations(
        "app/api/infra/data/repositories/leadSoftDelete/lead-soft-delete-extension.ts",
        source,
      ),
    ).toEqual([])
  })
})
