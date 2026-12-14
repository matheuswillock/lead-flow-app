import { prisma } from "../../prisma";

export type QuoteAdvisor = { name: string; whatsapp: string | null };

export interface IPublicLeadQuoteRepository {
  /** Nome e telefone do SDR para o botão de WhatsApp do cliente. Nunca o e-mail. */
  findAdvisor(profileId: string): Promise<QuoteAdvisor | null>;
  /** SDR responsável por um lead do time; null se o lead não existe ou não tem responsável. */
  findLeadAssignee(leadId: string, teamId: string): Promise<string | null>;
}

export class PublicLeadQuoteRepository implements IPublicLeadQuoteRepository {
  async findAdvisor(profileId: string): Promise<QuoteAdvisor | null> {
    const profile = await prisma.profile.findUnique({
      where: { id: profileId },
      select: { fullName: true, phone: true },
    });
    if (!profile) return null;
    const digits = profile.phone?.replace(/\D/g, "") ?? "";
    return { name: profile.fullName || "Consultor", whatsapp: digits.length >= 10 ? digits : null };
  }

  async findLeadAssignee(leadId: string, teamId: string): Promise<string | null> {
    const lead = await prisma.lead.findFirst({
      where: { id: leadId, teamId, deletedAt: null },
      select: { assignedTo: true },
    });
    return lead?.assignedTo ?? null;
  }
}

export const publicLeadQuoteRepository = new PublicLeadQuoteRepository();
