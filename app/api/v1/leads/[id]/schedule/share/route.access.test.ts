import { beforeEach, describe, expect, it, mock } from "bun:test";
import { NextRequest, NextResponse } from "next/server";
import { Output } from "@/lib/output";

mock.module("next/server", () => ({ NextRequest, NextResponse }));
mock.module("server-only", () => ({}));

const getTeamAccess = mock(async () => ({
  access: {
    profileId: "profile-1",
    managerId: "manager-1",
    teamId: "team-1",
    isMaster: false,
    teamMember: { role: "manager", functions: [] },
  },
}));
const createPublicShare = mock(async () => new Output(true, [], [], {}));
const featureAccessExecute = mock(async () => new Output(true, [], [], { slugs: [] }));

mock.module("@/app/api/v1/utils/teamAccess", () => ({
  getTeamAccess,
  hasLeadAccess: () => true,
}));
mock.module("@/app/api/useCases/featureAccess/FeatureAccessUseCase", () => ({
  featureAccessUseCase: { execute: featureAccessExecute },
}));
mock.module("@/app/api/useCases/scheduleShare/ScheduleShareComposition", () => ({
  scheduleShareUseCase: { createPublicShare },
}));

const { POST } = await import("./route");
const request = new NextRequest("http://localhost/api/v1/leads/lead-1/schedule/share", {
  method: "POST",
});
const params = Promise.resolve({ id: "lead-1" });

describe("POST /api/v1/leads/[id]/schedule/share — acesso Anti no-show", () => {
  beforeEach(() => {
    createPublicShare.mockClear();
    featureAccessExecute.mockClear();
  });

  it("bloqueia equipes sem grant antes de criar o link", async () => {
    featureAccessExecute.mockResolvedValue(new Output(true, [], [], { slugs: [] }));

    const response = await POST(request, { params });

    expect(response.status).toBe(403);
    expect(createPublicShare).not.toHaveBeenCalled();
  });

  it("permite criar o link quando a feature está concedida", async () => {
    featureAccessExecute.mockResolvedValue(
      new Output(true, [], [], { slugs: ["anti-no-show"] }),
    );

    const response = await POST(request, { params });

    expect(response.status).toBe(200);
    expect(createPublicShare).toHaveBeenCalledWith({
      leadId: "lead-1",
      teamId: "team-1",
      actorProfileId: "profile-1",
    });
  });
});
