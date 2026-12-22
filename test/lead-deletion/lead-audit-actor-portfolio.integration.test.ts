import { randomUUID } from "crypto";
import { afterAll, describe, expect, it, mock } from "bun:test";
import { NextRequest } from "next/server";
import {
  addMember,
  captureError,
  cleanupLeadDeletionFixtures,
  loadPrisma,
  makeActor,
  makeLead,
  makeScenario,
  makeTeam,
  readAuditForLead,
  teamAccessFor,
  trackLeadForCleanup,
  type AuditRecord,
} from "./support";

/**
 * Autor e origem nas escritas de finalização, agenda e carteira, e contrato das rotas e serviços tocados.
 *
 * Contrato (status, corpo, efeitos) é escrito e verde ANTES de cada extração de Prisma para repositório.
 * Autor vem do perfil autenticado levado desde a rota; origem `app` (rota) ou `import` (importação manual).
 * RED: finalização e carteira escreviam sem contexto, então a linha de auditoria saía sem autor.
 *
 * Rodar: copiar para o container com red.sh (ver CONTRATO.md).
 */
mock.module("server-only", () => ({}));

const prisma = await loadPrisma();

afterAll(() => cleanupLeadDeletionFixtures());

// Efeitos externos (Google, e-mail, Radar, cache) ficam fora do teste: só registramos a chamada.
const googleCalls: string[] = [];
const emailCalls: string[][] = [];
let currentAccess: ReturnType<typeof teamAccessFor> | null = null;

const teamAccessActual = await import("@/app/api/v1/utils/teamAccess");
mock.module("@/app/api/v1/utils/teamAccess", () => ({
  ...teamAccessActual,
  getTeamAccess: async () => ({ access: currentAccess }),
  hasLeadAccess: () => true,
}));

const radarActual = await import("@/app/api/useCases/radar/syncPortfolioToRadarInline");
mock.module("@/app/api/useCases/radar/syncPortfolioToRadarInline", () => ({
  ...radarActual,
  syncPortfolioToRadarInline: async () => undefined,
}));

const radarFinalizedActual = await import("@/app/api/useCases/radar/syncFinalizedToRadarInline");
mock.module("@/app/api/useCases/radar/syncFinalizedToRadarInline", () => ({
  ...radarFinalizedActual,
  syncFinalizedToRadarInline: async () => undefined,
}));

const invalidationActual = await import("@/lib/cache/invalidation");
mock.module("@/lib/cache/invalidation", () => ({
  ...invalidationActual,
  invalidateLeadCache: () => undefined,
  invalidatePortfolioCache: () => undefined,
  invalidateTeamCalendarCache: () => undefined,
}));

const googleActual = await import("@/app/api/services/googleCalendar/GoogleCalendarService");
mock.module("@/app/api/services/googleCalendar/GoogleCalendarService", () => ({
  ...googleActual,
  cancelCalendarEvent: async () => {
    googleCalls.push("cancel");
  },
  resendCalendarInvite: async () => {
    googleCalls.push("resend");
  },
}));

const emailActual = await import("@/lib/services/EmailService");
mock.module("@/lib/services/EmailService", () => ({
  ...emailActual,
  emailService: {
    sendMeetingInviteEmail: async (input: { to: string[] }) => {
      emailCalls.push(input.to);
      return { success: true, data: { id: "msg-contract-test" } };
    },
  },
}));

const { portfolioService } = await import("@/app/api/services/Portfolio/PortfolioService");

function jsonRequest(url: string, body?: unknown): NextRequest {
  return new NextRequest(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function auditFor(leadId: string, table?: string): Promise<AuditRecord[]> {
  const rows = await readAuditForLead(leadId);
  return table ? rows.filter((row) => row.metadata?.table === table) : rows;
}

/** A última linha da tabela (ou do lead) é a da operação que o teste acabou de fazer. */
function lastOf<T>(rows: T[]): T {
  const row = rows[rows.length - 1];
  if (!row) throw new Error("esperava ao menos uma linha de auditoria");
  return row;
}

async function actorTeam(tag: string) {
  const actor = await makeActor(`${tag}-actor`);
  const closer = await makeActor(`${tag}-closer`);
  const teamId = await makeTeam(actor.id, `Time ${tag}`);
  await addMember(teamId, actor.id, "manager", []);
  await addMember(teamId, closer.id, "operator", ["SDR"]);
  return { actor, closer, teamId };
}

const finalizeBody = (closerId: string) => ({
  amount: 1500,
  startDateAt: "2026-12-01",
  finalizedDateAt: "2026-12-10",
  closerId,
  operadora: "Operadora Teste",
  productName: "Plano Teste",
  contractType: "individual",
  source: "crm",
  contractHolder: { name: "Titular Teste", document: "12345678909", birthDate: "1980-05-10" },
  dependents: [{ name: "Dependente Teste", birthDate: "2010-01-01", parentesco: "filho", document: "" }],
});

describe("finalizar contrato — POST /api/v1/leads/{id}/finalize", () => {
  it("contrato: 200, mensagem, lead finalizado, venda, titular, dependente e carteira", async () => {
    const { actor, teamId } = await actorTeam("fin-contract");
    const leadId = await makeLead(teamId, actor.id, "Lead finalizar");
    trackLeadForCleanup(leadId);
    currentAccess = teamAccessFor(actor, teamId);
    const route = await import("@/app/api/v1/leads/[id]/finalize/route");

    const res = await route.POST(
      jsonRequest(`http://localhost/api/v1/leads/${leadId}/finalize`, finalizeBody(actor.id)),
      { params: Promise.resolve({ id: leadId }) },
    );
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.isValid).toBe(true);
    expect(body.successMessages).toEqual(["Contrato finalizado com sucesso"]);
    expect(body.result.lead.status).toBe("contract_finalized");
    expect(Number(body.result.leadFinalized.amount)).toBe(1500);

    const finalized = await prisma.leadFinalized.findFirst({ where: { leadId }, select: { id: true } });
    expect(finalized).not.toBeNull();
    const holder = await prisma.leadFinalizedHolder.findUnique({
      where: { leadFinalizedId: finalized!.id },
      select: { name: true },
    });
    expect(holder?.name).toBe("Titular Teste");
    expect(await prisma.leadFinalizedDependent.count({ where: { leadFinalizedId: finalized!.id } })).toBe(1);
    const portfolio = await prisma.leadPortfolio.findUnique({ where: { leadId }, select: { source: true } });
    expect(portfolio?.source).toBe("crm");
    const activity = await prisma.leadActivity.findFirst({
      where: { leadId, type: "status_change" },
      select: { createdBy: true, body: true },
    });
    expect(activity?.createdBy).toBe(actor.id);
    expect(activity?.body).toBe("Contrato finalizado no valor de R$ 1500.00");
  });

  it("valor zero: 400 com a mensagem e nenhuma escrita", async () => {
    const { actor, teamId } = await actorTeam("fin-zero");
    const leadId = await makeLead(teamId, actor.id);
    trackLeadForCleanup(leadId);
    currentAccess = teamAccessFor(actor, teamId);
    const route = await import("@/app/api/v1/leads/[id]/finalize/route");

    const res = await route.POST(
      jsonRequest(`http://localhost/api/v1/leads/${leadId}/finalize`, { ...finalizeBody(actor.id), amount: 0 }),
      { params: Promise.resolve({ id: leadId }) },
    );
    const body = await res.json();

    expect(res.status).toBe(400);
    expect(body.errorMessages).toEqual(["O valor do contrato deve ser maior que zero"]);
    expect(await prisma.leadFinalized.count({ where: { leadId } })).toBe(0);
  });

  it("lead de outro time: 404 sem escrita", async () => {
    const { actor, teamId } = await actorTeam("fin-404");
    const other = await makeTeam(actor.id, "Time alheio");
    const leadId = await makeLead(other, actor.id);
    trackLeadForCleanup(leadId);
    currentAccess = teamAccessFor(actor, teamId);
    const route = await import("@/app/api/v1/leads/[id]/finalize/route");

    const res = await route.POST(
      jsonRequest(`http://localhost/api/v1/leads/${leadId}/finalize`, finalizeBody(actor.id)),
      { params: Promise.resolve({ id: leadId }) },
    );

    expect(res.status).toBe(404);
    expect(await prisma.leadFinalized.count({ where: { leadId } })).toBe(0);
  });

  it("autor e origem: venda, lead e carteira saem com o perfil autenticado e source app", async () => {
    const { actor, teamId } = await actorTeam("fin-audit");
    const leadId = await makeLead(teamId, actor.id);
    trackLeadForCleanup(leadId);
    currentAccess = teamAccessFor(actor, teamId);
    const route = await import("@/app/api/v1/leads/[id]/finalize/route");

    await route.POST(
      jsonRequest(`http://localhost/api/v1/leads/${leadId}/finalize`, finalizeBody(actor.id)),
      { params: Promise.resolve({ id: leadId }) },
    );

    const sale = lastOf(await auditFor(leadId, "corretor_studio_lead_finalized"));
    expect(sale.actorProfileId).toBe(actor.id);
    expect(sale.metadata?.source).toBe("app");
    expect(sale.metadata?.actorSource).toBe("context");

    const lead = lastOf((await auditFor(leadId, "corretor_studio_leads")).filter((r) => r.after !== null && "status" in r.after));
    expect(lead.actorProfileId).toBe(actor.id);
    expect(lead.after).toEqual({ status: "contract_finalized", currentValue: 1500 });

    const portfolio = lastOf(await auditFor(leadId, "corretor_studio_lead_portfolio"));
    expect(portfolio.actorProfileId).toBe(actor.id);
    expect(portfolio.metadata?.source).toBe("app");
  });
});

describe("cancelar agendamento — POST /api/v1/leads/{id}/schedule/cancel", () => {
  it("contrato: 200, agenda removida, reunião zerada, atividade registrada", async () => {
    const scenario = await makeScenario("can-contract");
    trackLeadForCleanup(scenario.leadId);
    currentAccess = teamAccessFor(scenario.manager, scenario.teamId);
    const route = await import("@/app/api/v1/leads/[id]/schedule/cancel/route");

    const res = await route.POST(
      jsonRequest(`http://localhost/api/v1/leads/${scenario.leadId}/schedule/cancel`),
      { params: Promise.resolve({ id: scenario.leadId }) },
    );
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.successMessages).toEqual(["Agendamento cancelado com sucesso"]);
    expect(await prisma.leadsSchedule.findUnique({ where: { leadId: scenario.leadId } })).toBeNull();
    const lead = await prisma.lead.findUnique({ where: { id: scenario.leadId }, select: { meetingDate: true } });
    expect(lead?.meetingDate).toBeNull();
    const activity = await prisma.leadActivity.findFirst({
      where: { leadId: scenario.leadId, body: "Agendamento cancelado" },
      select: { type: true },
    });
    expect(activity?.type).toBe("note");
  });

  it("sem agendamento: 404 com a mensagem", async () => {
    const actor = await makeActor("can-404");
    const teamId = await makeTeam(actor.id, "Time can 404");
    await addMember(teamId, actor.id, "manager", []);
    const leadId = await makeLead(teamId, actor.id);
    trackLeadForCleanup(leadId);
    currentAccess = teamAccessFor(actor, teamId);
    const route = await import("@/app/api/v1/leads/[id]/schedule/cancel/route");

    const res = await route.POST(
      jsonRequest(`http://localhost/api/v1/leads/${leadId}/schedule/cancel`),
      { params: Promise.resolve({ id: leadId }) },
    );
    const body = await res.json();

    expect(res.status).toBe(404);
    expect(body.errorMessages).toEqual(["Agendamento não encontrado"]);
  });

  it("autor e origem: a exclusão da agenda e a reunião zerada saem com o perfil autenticado", async () => {
    const scenario = await makeScenario("can-audit");
    trackLeadForCleanup(scenario.leadId);
    currentAccess = teamAccessFor(scenario.manager, scenario.teamId);
    const route = await import("@/app/api/v1/leads/[id]/schedule/cancel/route");

    await route.POST(
      jsonRequest(`http://localhost/api/v1/leads/${scenario.leadId}/schedule/cancel`),
      { params: Promise.resolve({ id: scenario.leadId }) },
    );

    const removed = lastOf(
      (await auditFor(scenario.leadId, "corretor_studio_leads_schedule")).filter((r) => r.action === "DELETE"),
    );
    expect(removed.actorProfileId).toBe(scenario.manager.id);
    expect(removed.metadata?.source).toBe("app");
  });
});

describe("reenviar convite — POST /api/v1/leads/{id}/schedule/resend", () => {
  async function resendScenario(tag: string) {
    const scenario = await makeScenario(tag);
    trackLeadForCleanup(scenario.leadId);
    // O closer precisa ter e-mail; a rota exige closer vinculado ao lead.
    await prisma.lead.update({ where: { id: scenario.leadId }, data: { closerId: scenario.manager.id } });
    currentAccess = teamAccessFor(scenario.manager, scenario.teamId);
    return scenario;
  }

  it("contrato: 200 com o convite enviado por e-mail para novos participantes", async () => {
    const scenario = await resendScenario("res-contract");
    const route = await import("@/app/api/v1/leads/[id]/schedule/resend/route");
    emailCalls.length = 0;

    const res = await route.POST(
      jsonRequest(`http://localhost/api/v1/leads/${scenario.leadId}/schedule/resend`, {
        target: "new",
        emails: ["convidado@example.com"],
      }),
      { params: Promise.resolve({ id: scenario.leadId }) },
    );
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.successMessages).toEqual(["Convite reenviado para novos participantes"]);
    expect(body.result.inviteDispatch.status).toBe("sent_resend");
    expect(emailCalls).toEqual([["convidado@example.com"]]);
    const schedule = await prisma.leadsSchedule.findUnique({
      where: { leadId: scenario.leadId },
      select: { inviteDispatchStatus: true },
    });
    expect(schedule?.inviteDispatchStatus).toBe("sent_resend");
    const activity = await prisma.leadActivity.findFirst({
      where: { leadId: scenario.leadId, body: "Reenvio de convite enviado por e-mail." },
      select: { id: true },
    });
    expect(activity).not.toBeNull();
  });

  it("lista vazia para 'new': 400 com a mensagem e sem envio", async () => {
    const scenario = await resendScenario("res-400");
    const route = await import("@/app/api/v1/leads/[id]/schedule/resend/route");
    emailCalls.length = 0;

    const res = await route.POST(
      jsonRequest(`http://localhost/api/v1/leads/${scenario.leadId}/schedule/resend`, { target: "new", emails: [] }),
      { params: Promise.resolve({ id: scenario.leadId }) },
    );
    const body = await res.json();

    expect(res.status).toBe(400);
    expect(body.errorMessages).toEqual(["Informe pelo menos um participante"]);
    expect(emailCalls).toEqual([]);
  });

  it("autor e origem: a atualização do despacho sai com o perfil autenticado", async () => {
    const scenario = await resendScenario("res-audit");
    const route = await import("@/app/api/v1/leads/[id]/schedule/resend/route");

    await route.POST(
      jsonRequest(`http://localhost/api/v1/leads/${scenario.leadId}/schedule/resend`, {
        target: "new",
        emails: ["auditado@example.com"],
      }),
      { params: Promise.resolve({ id: scenario.leadId }) },
    );

    const row = lastOf(
      (await auditFor(scenario.leadId, "corretor_studio_leads_schedule")).filter(
        (r) => r.after !== null && "inviteDispatchStatus" in r.after,
      ),
    );
    expect(row.actorProfileId).toBe(scenario.manager.id);
    expect(row.metadata?.source).toBe("app");
  });
});

describe("carteira — PortfolioService", () => {
  async function portfolioTeam(tag: string) {
    const master = await makeActor(`${tag}-master`);
    const actor = await makeActor(`${tag}-manager`);
    const closer = await makeActor(`${tag}-closer`);
    const teamId = await makeTeam(master.id, `Time ${tag}`);
    await addMember(teamId, actor.id, "manager", []);
    await addMember(teamId, closer.id, "operator", ["SDR"]);
    return { master, actor, closer, teamId };
  }

  const holder = { name: "Titular Carteira", birthDate: "1985-02-02", document: "12345678909" };

  it("contrato: criar entrada direta devolve o detalhe com o valor da venda e a origem", async () => {
    const { actor, closer, teamId } = await portfolioTeam("pf-create");
    const detail = await portfolioService.createPortfolioEntry(teamId, actor.id, {
      name: "Cliente Direto",
      email: "direto@example.com",
      phone: "11999990000",
      source: "manual",
      contractType: "individual",
      amount: 2000,
      startDateAt: "2026-01-05T00:00:00.000Z",
      finalizedDateAt: "2026-01-10T00:00:00.000Z",
      closerId: closer.id,
      operadora: "Operadora Direta",
      holder,
      dependents: [],
    } as never);
    trackLeadForCleanup(detail.leadId);

    expect(detail.saleValue).toBe(2000);
    expect(detail.source).toBe("manual");
    const lead = await prisma.lead.findUnique({ where: { id: detail.leadId }, select: { status: true } });
    expect(lead?.status).toBe("contract_finalized");
  });

  it("autor e origem: entrada direta grava a criação do lead com o perfil e source app", async () => {
    const { actor, closer, teamId } = await portfolioTeam("pf-create-audit");
    const detail = await portfolioService.createPortfolioEntry(teamId, actor.id, {
      name: "Cliente Auditado",
      email: "auditado@example.com",
      phone: "11999990001",
      source: "manual",
      contractType: "individual",
      amount: 300,
      startDateAt: "2026-01-05T00:00:00.000Z",
      finalizedDateAt: "2026-01-10T00:00:00.000Z",
      closerId: closer.id,
      operadora: "Operadora Auditada",
      holder,
      dependents: [],
    } as never);
    trackLeadForCleanup(detail.leadId);

    const row = lastOf((await auditFor(detail.leadId, "corretor_studio_leads")).filter((r) => r.event === "CREATE"));
    expect(row.actorProfileId).toBe(actor.id);
    expect(row.metadata?.source).toBe("app");
    const sale = lastOf(await auditFor(detail.leadId, "corretor_studio_lead_finalized"));
    expect(sale.actorProfileId).toBe(actor.id);
  });

  it("contrato: importação devolve o id do lead e a entrada aparece na listagem", async () => {
    const { actor, closer, teamId } = await portfolioTeam("pf-import");
    const leadId = await portfolioService.createPortfolioEntryFromImport(teamId, actor.id, actor.id, {
      name: "Importado",
      email: null,
      phone: "11999990002",
      source: "brokerage_transfer",
      contractType: "individual",
      amount: 800,
      startDateAt: new Date("2026-02-01T00:00:00.000Z"),
      finalizedDateAt: new Date("2026-02-03T00:00:00.000Z"),
      closerId: closer.id,
      operadora: "Operadora Importada",
      holder: null,
    } as never);
    trackLeadForCleanup(leadId);

    const list = await portfolioService.listPortfolio({
      teamId,
      profileId: actor.id,
      isManager: true,
      isCloser: false,
      page: 1,
      pageSize: 10,
    } as never);
    expect(list.rows.map((r) => r.leadId)).toContain(leadId);
    expect(list.stats.totalClients).toBe(1);
    expect(list.availableOperadoras).toEqual(["Operadora Importada"]);
  });

  it("autor e origem: importação grava com o perfil que importou e source import", async () => {
    const { actor, closer, teamId } = await portfolioTeam("pf-import-audit");
    const leadId = await portfolioService.createPortfolioEntryFromImport(teamId, actor.id, actor.id, {
      name: "Importado auditado",
      email: null,
      phone: "11999990003",
      source: "manual",
      contractType: "individual",
      amount: 100,
      startDateAt: new Date("2026-02-01T00:00:00.000Z"),
      finalizedDateAt: new Date("2026-02-03T00:00:00.000Z"),
      closerId: closer.id,
      operadora: "Operadora X",
      holder: null,
    } as never);
    trackLeadForCleanup(leadId);

    const row = lastOf((await auditFor(leadId, "corretor_studio_leads")).filter((r) => r.event === "CREATE"));
    expect(row.actorProfileId).toBe(actor.id);
    expect(row.metadata?.source).toBe("import");
  });

  it("contrato: renovar pela carteira aplica o novo valor no contrato e consome o renewalAmount", async () => {
    const { actor, closer, teamId } = await portfolioTeam("pf-renew");
    const leadId = await portfolioService.createPortfolioEntryFromImport(teamId, actor.id, actor.id, {
      name: "Renovação", email: null, phone: "11999990004", source: "manual", contractType: "individual",
      amount: 100, startDateAt: new Date("2026-02-01T00:00:00.000Z"), finalizedDateAt: new Date("2026-02-03T00:00:00.000Z"),
      closerId: closer.id, operadora: "Operadora R", holder: null,
    } as never);
    trackLeadForCleanup(leadId);

    const row = await portfolioService.updatePortfolioEntry(leadId, teamId, actor.id, true, false, {
      renewalStatus: "renewed",
      renewalAmount: 900,
    } as never);

    expect(row.renewalStatus).toBe("renewed");
    expect(row.renewalAmount).toBeNull();
    expect(row.saleValue).toBe(900);
  });

  it("autor e origem: renovação grava a carteira e o valor do lead com o perfil autenticado", async () => {
    const { actor, closer, teamId } = await portfolioTeam("pf-renew-audit");
    const leadId = await portfolioService.createPortfolioEntryFromImport(teamId, actor.id, actor.id, {
      name: "Renovação auditada", email: null, phone: "11999990005", source: "manual", contractType: "individual",
      amount: 100, startDateAt: new Date("2026-02-01T00:00:00.000Z"), finalizedDateAt: new Date("2026-02-03T00:00:00.000Z"),
      closerId: closer.id, operadora: "Operadora R2", holder: null,
    } as never);
    trackLeadForCleanup(leadId);

    await portfolioService.updatePortfolioEntry(leadId, teamId, actor.id, true, false, {
      renewalStatus: "renewed",
      renewalAmount: 700,
    } as never);

    const portfolio = lastOf(
      (await auditFor(leadId, "corretor_studio_lead_portfolio")).filter((r) => r.after !== null && "renewalStatus" in r.after),
    );
    expect(portfolio.actorProfileId).toBe(actor.id);
    const lead = lastOf((await auditFor(leadId, "corretor_studio_leads")).filter((r) => r.after !== null && "ticket" in r.after));
    expect(lead.actorProfileId).toBe(actor.id);
    expect(lead.metadata?.source).toBe("app");
  });

  it("contrato: editar o detalhe atualiza plano, operadora e valor e devolve o detalhe", async () => {
    const { actor, closer, teamId } = await portfolioTeam("pf-detail");
    const leadId = await portfolioService.createPortfolioEntryFromImport(teamId, actor.id, actor.id, {
      name: "Detalhe", email: null, phone: "11999990006", source: "manual", contractType: "individual",
      amount: 100, startDateAt: new Date("2026-02-01T00:00:00.000Z"), finalizedDateAt: new Date("2026-02-03T00:00:00.000Z"),
      closerId: closer.id, operadora: "Operadora D", holder: null,
    } as never);
    trackLeadForCleanup(leadId);

    const detail = await portfolioService.updatePortfolioEntryDetail(leadId, teamId, actor.id, true, false, {
      soldPlan: "Plano Novo",
      operadora: "Operadora Nova",
      amount: 1200,
    } as never);

    expect(detail.soldPlan).toBe("Plano Novo");
    expect(detail.contract?.operadora).toBe("Operadora Nova");
    expect(detail.contract?.amount).toBe(1200);
  });

  it("autor e origem: editar o detalhe grava a venda com o perfil autenticado", async () => {
    const { actor, closer, teamId } = await portfolioTeam("pf-detail-audit");
    const leadId = await portfolioService.createPortfolioEntryFromImport(teamId, actor.id, actor.id, {
      name: "Detalhe auditado", email: null, phone: "11999990007", source: "manual", contractType: "individual",
      amount: 100, startDateAt: new Date("2026-02-01T00:00:00.000Z"), finalizedDateAt: new Date("2026-02-03T00:00:00.000Z"),
      closerId: closer.id, operadora: "Operadora DA", holder: null,
    } as never);
    trackLeadForCleanup(leadId);

    await portfolioService.updatePortfolioEntryDetail(leadId, teamId, actor.id, true, false, {
      operadora: "Operadora Auditada 2",
      soldPlan: "Plano Auditado",
    } as never);

    const sale = lastOf(
      (await auditFor(leadId, "corretor_studio_lead_finalized")).filter((r) => r.after !== null && "operadora" in r.after),
    );
    expect(sale.actorProfileId).toBe(actor.id);
    expect(sale.metadata?.source).toBe("app");
    const lead = lastOf((await auditFor(leadId, "corretor_studio_leads")).filter((r) => r.after !== null && "soldPlan" in r.after));
    expect(lead.actorProfileId).toBe(actor.id);
  });

  it("contrato: closer de outra carteira não lê nem edita o detalhe", async () => {
    const { actor, closer, teamId } = await portfolioTeam("pf-denied");
    const leadId = await portfolioService.createPortfolioEntryFromImport(teamId, actor.id, actor.id, {
      name: "Negado", email: null, phone: "11999990008", source: "manual", contractType: "individual",
      amount: 100, startDateAt: new Date("2026-02-01T00:00:00.000Z"), finalizedDateAt: new Date("2026-02-03T00:00:00.000Z"),
      closerId: closer.id, operadora: "Operadora N", holder: null,
    } as never);
    trackLeadForCleanup(leadId);
    const outsider = await makeActor("pf-denied-outsider");

    const readError = await captureError(() =>
      portfolioService.getPortfolioEntryDetail(leadId, teamId, outsider.id, false, true),
    );
    const editError = await captureError(() =>
      portfolioService.updatePortfolioEntryDetail(leadId, teamId, outsider.id, false, true, { soldPlan: "x" } as never),
    );

    expect(readError?.message).toBe("Acesso negado: você só pode visualizar leads da sua própria carteira");
    expect(editError?.message).toBe("Acesso negado: você só pode editar leads da sua própria carteira");
  });

  it("entrada inexistente: erro com a mesma mensagem", async () => {
    const actor = await makeActor("pf-missing");
    const teamId = await makeTeam(actor.id, "Time pf missing");
    const error = await captureError(() =>
      portfolioService.getPortfolioEntryDetail(randomUUID(), teamId, actor.id, true, false),
    );
    expect(error?.message).toBe("Entrada de carteira não encontrada");
  });
});
