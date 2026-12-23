import { describe, expect, it } from "bun:test";
import { GET } from "./route";

describe("llms.txt: exclusão de lead", () => {
  it("descreve studio_delete_lead como ida à lixeira de 30 dias, sem dizer que é permanente", async () => {
    const text = await (await GET()).text();
    const line = text.split("\n").find((item) => item.includes("studio_delete_lead")) ?? "";

    expect(line).toContain("lixeira");
    expect(line).toContain("30 dias");
    expect(line).toContain("5 exclusões em 5 minutos");
    expect(line).not.toContain("permanentemente");
  });
});
