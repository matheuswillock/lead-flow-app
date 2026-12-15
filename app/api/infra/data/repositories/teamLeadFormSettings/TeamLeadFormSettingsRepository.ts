import { prisma } from "../../prisma";
import type { ITeamLeadFormSettingsRepository } from "./ITeamLeadFormSettingsRepository";

export class TeamLeadFormSettingsRepository implements ITeamLeadFormSettingsRepository {
  async findQuoteEnabled(teamId: string): Promise<boolean | null> {
    const team = await prisma.team.findFirst({
      where: { id: teamId, deletedAt: null },
      select: { leadFormQuoteEnabled: true },
    });
    return team ? team.leadFormQuoteEnabled : null;
  }

  async updateQuoteEnabled(input: { teamId: string; enabled: boolean }): Promise<boolean | null> {
    const result = await prisma.team.updateMany({
      where: { id: input.teamId, deletedAt: null },
      data: { leadFormQuoteEnabled: input.enabled },
    });
    return result.count === 1 ? input.enabled : null;
  }
}

export const teamLeadFormSettingsRepository = new TeamLeadFormSettingsRepository();
