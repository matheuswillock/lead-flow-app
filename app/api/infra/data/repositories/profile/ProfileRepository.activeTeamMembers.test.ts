import { beforeEach, describe, expect, it, mock } from "bun:test";

const profileFindUnique = mock(async () => null as unknown);
const teamMemberFindUnique = mock(async () => null as unknown);
const teamMemberFindMany = mock(async () => [] as unknown[]);

mock.module("@/app/api/infra/data/prisma", () => ({
  prisma: {
    profile: {
      findUnique: profileFindUnique,
    },
    teamMember: {
      findUnique: teamMemberFindUnique,
      findMany: teamMemberFindMany,
    },
  },
  withPrismaRetry: async (callback: () => Promise<unknown>) => callback(),
}));

const { profileRepository } = await import("./ProfileRepository");

describe("ProfileRepository.findBySupabaseIdWithRelations active team members", () => {
  beforeEach(() => {
    profileFindUnique.mockReset();
    teamMemberFindUnique.mockReset();
    teamMemberFindMany.mockReset();
  });

  it("returns only operators who belong to the active team", async () => {
    const activeTeamMember = {
      id: "active-operator",
      fullName: "Closer do time ativo",
      profileIconUrl: null,
      email: "active@example.test",
      role: "operator",
      functions: ["CLOSER"],
      googleConnection: null,
    };
    profileFindUnique.mockResolvedValue({
      id: "master-profile",
      supabaseId: "master-supabase-id",
      role: "manager",
      isMaster: true,
      activeTeamId: "active-team",
      operators: [
        activeTeamMember,
        {
          ...activeTeamMember,
          id: "other-team-operator",
          fullName: "Closer de outro time",
          email: "other@example.test",
        },
      ],
    });
    teamMemberFindUnique.mockResolvedValue({
      role: "manager",
      functions: ["CLOSER"],
      canCreateAccountUsers: false,
      canManageAccountTeams: false,
      canTransferAccountLeads: false,
    });
    teamMemberFindMany.mockResolvedValue([
      {
        profile: activeTeamMember,
        role: "operator",
        functions: ["CLOSER"],
      },
    ]);

    const profile = (await profileRepository.findBySupabaseIdWithRelations(
      "master-supabase-id",
    )) as unknown as { operators: unknown[] } | null;

    expect(profile?.operators).toEqual([activeTeamMember]);
    expect(teamMemberFindMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { teamId: "active-team" } }),
    );
  });

  it("does not return team members when the profile lacks active-team membership", async () => {
    profileFindUnique.mockResolvedValue({
      id: "master-profile",
      supabaseId: "master-supabase-id",
      role: "manager",
      isMaster: true,
      activeTeamId: "other-team",
      operators: [{ id: "other-team-operator" }],
    });
    teamMemberFindUnique.mockResolvedValue(null);

    const profile = (await profileRepository.findBySupabaseIdWithRelations(
      "master-supabase-id",
    )) as unknown as { operators: unknown[] } | null;

    expect(profile?.operators).toEqual([]);
    expect(teamMemberFindMany).not.toHaveBeenCalled();
  });
});
