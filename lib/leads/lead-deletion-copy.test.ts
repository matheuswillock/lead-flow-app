import { describe, expect, it } from "bun:test";

// RED: lib/leads/lead-deletion-copy.ts ainda nao existe. O import e dinamico dentro de cada
// teste para que a falha seja o comportamento ausente, e nao um erro de compilacao do arquivo.

// 2026-12-22T15:05Z = 12:05 em America/Sao_Paulo (UTC-3, sem horario de verao desde 2019).
const PAUSED_UNTIL = new Date("2026-12-22T15:05:00.000Z");

describe("leadDeleteDialogDescription", () => {
  it("usa o texto aprovado do diálogo de exclusão com o nome do lead", async () => {
    const { leadDeleteDialogDescription } = await import("./lead-deletion-copy");

    expect(leadDeleteDialogDescription("Maria Silva")).toBe(
      "Maria Silva sai do funil. Por 30 dias, o gestor do time ou o suporte do Corretor Studio pode recuperar este lead. Depois disso, ele é apagado definitivamente.",
    );
  });
});

describe("leadDeletionPausedMessage", () => {
  it("mostra o horário de liberação em America/Sao_Paulo e a regra de 5 exclusões em 5 minutos", async () => {
    const { leadDeletionPausedMessage } = await import("./lead-deletion-copy");

    expect(leadDeletionPausedMessage(PAUSED_UNTIL)).toBe(
      "Exclusões pausadas até 12:05. O time excluiu 5 leads em 5 minutos.",
    );
  });

  it("aceita o horário como texto ISO, como chega da API", async () => {
    const { leadDeletionPausedMessage } = await import("./lead-deletion-copy");

    expect(leadDeletionPausedMessage(PAUSED_UNTIL.toISOString())).toBe(
      "Exclusões pausadas até 12:05. O time excluiu 5 leads em 5 minutos.",
    );
  });
});

describe("notificação LEAD_DELETION_BURST", () => {
  it("título e texto do link que levam a Leads excluídos", async () => {
    const { LEAD_DELETION_BURST_BADGE_LABEL, LEAD_DELETION_BURST_LINK_LABEL } = await import("./lead-deletion-copy");

    expect(LEAD_DELETION_BURST_BADGE_LABEL).toBe("Leads excluídos");
    expect(LEAD_DELETION_BURST_LINK_LABEL).toBe("Ver leads excluídos");
  });
});

describe("itens do diálogo de exclusão de conta conforme o papel", () => {
  it("master: lista operadores e managers que também saem", async () => {
    const { accountDeletionImpactItems } = await import("./lead-deletion-copy");

    expect(accountDeletionImpactItems(true)).toEqual([
      "Sua conta e todos os dados pessoais",
      "Todos os operadores vinculados à sua conta",
      "Todos os managers relacionados",
    ]);
  });

  it("operador ou manager: não lista operadores nem managers, que não são apagados", async () => {
    const { accountDeletionImpactItems } = await import("./lead-deletion-copy");

    expect(accountDeletionImpactItems(false)).toEqual(["Sua conta e todos os dados pessoais"]);
  });
});

describe("avisos de exclusão de conta e de time sobre os leads", () => {
  it("dono da conta: prazo de 30 dias, sem prometer restauração pelo app", async () => {
    const { OWNER_ACCOUNT_DELETION_LEADS_NOTICE } = await import("./lead-deletion-copy");

    expect(OWNER_ACCOUNT_DELETION_LEADS_NOTICE).toBe(
      "Os leads do seu time ficam guardados por 30 dias e depois são apagados definitivamente. Recuperá-los nesse prazo depende do suporte do Corretor Studio.",
    );
  });

  it("exclusão de time: leads na lixeira por 30 dias, com o suporte como caminho de recuperação", async () => {
    const { TEAM_DELETION_LEADS_NOTICE } = await import("./lead-deletion-copy");

    expect(TEAM_DELETION_LEADS_NOTICE).toBe(
      "Os leads do time vão para a lixeira por 30 dias e depois são apagados definitivamente. O suporte do Corretor Studio pode recuperá-los nesse prazo.",
    );
  });

  it("operador ou manager excluindo a própria conta: os leads continuam no time, sem responsável", async () => {
    const { MEMBER_ACCOUNT_DELETION_LEADS_NOTICE } = await import("./lead-deletion-copy");

    expect(MEMBER_ACCOUNT_DELETION_LEADS_NOTICE).toBe("Seus leads continuam no time, sem responsável.");
  });

  it("remoção de usuário do time: não apaga leads, eles ficam sem responsável", async () => {
    const { MEMBER_REMOVAL_LEADS_NOTICE } = await import("./lead-deletion-copy");

    expect(MEMBER_REMOVAL_LEADS_NOTICE).toBe("Os leads dele continuam no time, sem responsável.");
  });
});

describe("avisos dos diálogos de exclusão no backoffice", () => {
  it("exclusão de cliente: times e leads guardados por 30 dias, sem restauração de conta pelo backoffice", async () => {
    const { BACKOFFICE_CLIENT_DELETION_LEADS_NOTICE } = await import("./lead-deletion-copy");

    expect(BACKOFFICE_CLIENT_DELETION_LEADS_NOTICE).toBe(
      "Os times e os leads do cliente ficam guardados por 30 dias e depois são apagados definitivamente. O backoffice não restaura a conta: nesse prazo, recuperar os dados depende da equipe técnica.",
    );
  });

  it("exclusão de membro que é master de outra conta: times e leads dessa conta guardados por 30 dias", async () => {
    const { BACKOFFICE_MASTER_MEMBER_DELETION_LEADS_NOTICE } = await import("./lead-deletion-copy");

    expect(BACKOFFICE_MASTER_MEMBER_DELETION_LEADS_NOTICE).toBe(
      "Os times e os leads da conta dele ficam guardados por 30 dias e depois são apagados definitivamente. O backoffice não restaura a conta: nesse prazo, recuperar os dados depende da equipe técnica.",
    );
  });
});
