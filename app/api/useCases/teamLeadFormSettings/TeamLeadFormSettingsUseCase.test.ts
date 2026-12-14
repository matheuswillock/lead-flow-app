import { describe, expect, it } from "bun:test";
import { FEATURE_SLUGS } from "@/lib/features/feature-slugs";
import type { ITeamLeadFormSettingsRepository } from "@/app/api/infra/data/repositories/teamLeadFormSettings/ITeamLeadFormSettingsRepository";
import { LEAD_FORM_SETTINGS_MESSAGES, TeamLeadFormSettingsUseCase } from "./TeamLeadFormSettingsUseCase";

function setup(opts: { stored?: boolean | null; simulator?: boolean } = {}) {
  let stored = opts.stored === undefined ? false : opts.stored;
  const checked: string[] = [];
  const repository: ITeamLeadFormSettingsRepository = {
    async findQuoteEnabled() {
      return stored;
    },
    async updateQuoteEnabled({ enabled }) {
      if (stored === null) return null;
      stored = enabled;
      return enabled;
    },
  };
  const features = {
    async hasTeamFeatureAccess({ featureSlug }: { teamId: string; featureSlug: string }) {
      checked.push(featureSlug);
      return opts.simulator ?? true;
    },
  };
  return { useCase: new TeamLeadFormSettingsUseCase(repository, features), checked, stored: () => stored };
}

describe("TeamLeadFormSettingsUseCase", () => {
  it("só considera a cotação ligada quando o time tem o simulador", async () => {
    const { useCase, checked } = setup({ stored: true, simulator: false });
    expect(await useCase.resolve("t1")).toEqual({ quoteEnabled: false, simulatorAvailable: false });
    expect(checked).toEqual([FEATURE_SLUGS.CRM_SIMULATOR]);
  });

  it("devolve o estado gravado quando o simulador está disponível", async () => {
    const { useCase } = setup({ stored: true });
    const output = await useCase.get("t1");
    expect(output.isValid).toBe(true);
    expect(output.result).toEqual({ quoteEnabled: true, simulatorAvailable: true });
  });

  it("recusa ligar sem o simulador e não grava", async () => {
    const { useCase, stored } = setup({ stored: false, simulator: false });
    const output = await useCase.updateQuoteEnabled({ teamId: "t1", enabled: true });
    expect(output.isValid).toBe(false);
    expect(output.errorMessages).toEqual([LEAD_FORM_SETTINGS_MESSAGES.SIMULATOR_UNAVAILABLE]);
    expect(stored()).toBe(false);
  });

  it("permite desligar mesmo sem o simulador", async () => {
    const { useCase, stored } = setup({ stored: true, simulator: false });
    const output = await useCase.updateQuoteEnabled({ teamId: "t1", enabled: false });
    expect(output.isValid).toBe(true);
    expect(stored()).toBe(false);
  });

  it("liga a cotação e informa time inexistente", async () => {
    const ok = setup();
    expect((await ok.useCase.updateQuoteEnabled({ teamId: "t1", enabled: true })).result).toEqual({
      quoteEnabled: true,
      simulatorAvailable: true,
    });
    const missing = setup({ stored: null });
    expect((await missing.useCase.get("t1")).errorMessages).toEqual([LEAD_FORM_SETTINGS_MESSAGES.TEAM_NOT_FOUND]);
    expect((await missing.useCase.updateQuoteEnabled({ teamId: "t1", enabled: false })).errorMessages).toEqual([
      LEAD_FORM_SETTINGS_MESSAGES.TEAM_NOT_FOUND,
    ]);
  });
});
