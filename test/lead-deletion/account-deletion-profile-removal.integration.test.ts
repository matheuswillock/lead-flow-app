import { afterAll, beforeAll, describe, expect, it, mock } from "bun:test";
import { randomUUID } from "crypto";
import {
  addMember,
  cleanupLeadDeletionFixtures,
  dateOf,
  loadPrisma,
  makeActor,
  makeScenario,
  readRowJson,
} from "./support";

/**
 * Exclusão de conta e rollback de perfil no banco real (stack de testes).
 * - Rollback de perfil sem leads continua sendo delete físico.
 * - Perfil com lead ligado não é apagado fisicamente: vira exclusão lógica e o lead segue ativo.
 * - Falha ao remover o login (beforeCommit) desfaz TODA a exclusão: nada fica pela metade.
 *
 * Leitura do estado por SQL puro: o cliente da aplicação esconde leads excluídos.
 *
 * Rodar: bun run test:integration:lead-deletion:local
 */
mock.module("server-only", () => ({}));
const prisma = await loadPrisma();

type ProfileRow = { id: string; deletedAt: Date | null; email: string } | null;

async function readProfile(profileId: string): Promise<ProfileRow> {
  const rows = await prisma.$queryRawUnsafe<Array<{ row: Record<string, unknown> }>>(
    `SELECT to_jsonb(t) AS row FROM corretor_studio_profiles t WHERE t.id = $1::uuid`,
    profileId,
  );
  const row = rows[0]?.row;
  if (!row) return null;
  return {
    id: String(row.id),
    deletedAt: dateOf(row, "deletedAt"),
    email: String(row.email),
  };
}

describe("exclusão de conta e rollback de perfil — banco real", () => {
  beforeAll(async () => {
    await import("@/app/api/infra/data/repositories/managerUser/ManagerUserRepository");
  }, 60_000);

  afterAll(() => cleanupLeadDeletionFixtures());

  it("rollback de perfil recém-criado, sem leads: o registro é apagado fisicamente", async () => {
    const { ManagerUserRepository } = await import(
      "@/app/api/infra/data/repositories/managerUser/ManagerUserRepository"
    );
    const fresh = await makeActor("rollback-sem-lead", "operator");

    await new ManagerUserRepository().deleteOperatorHard(fresh.id);

    expect(await readProfile(fresh.id)).toBeNull();
  });

  it("ManagerUserRepository.deleteOperatorHard com lead ainda atribuído: não apaga o perfil fisicamente e o lead segue ativo", async () => {
    const { ManagerUserRepository } = await import(
      "@/app/api/infra/data/repositories/managerUser/ManagerUserRepository"
    );
    const scenario = await makeScenario("operador-com-lead");
    const assignedLead = await prisma.lead.create({
      data: {
        leadCode: `LDOPER${Date.now()}`,
        managerId: scenario.manager.id,
        teamId: scenario.teamId,
        name: "Lead atribuído ao operador",
        status: "new_opportunity",
        assignedTo: scenario.operator.id,
      },
      select: { id: true },
    });

    await new ManagerUserRepository().deleteOperatorHard(scenario.operator.id);

    const profile = await readProfile(scenario.operator.id);
    expect(profile, "o perfil com lead não pode sumir do banco").not.toBeNull();
    expect(profile?.deletedAt).not.toBeNull();
    const lead = await readRowJson("corretor_studio_leads", assignedLead.id);
    expect(lead, "o lead do operador não pode sumir").not.toBeNull();
    expect(dateOf(lead, "deletedAt"), "o lead deve continuar ATIVO").toBeNull();
    expect(lead?.assignedTo ?? null, "o responsável deve ser limpo").toBeNull();
  });

  it("falha ao remover o login do master (beforeCommit): nada é gravado, nem o lead, nem o perfil, nem o time", async () => {
    const { accountDeletionRepository } = await import(
      "@/app/api/infra/data/repositories/accountDeletion/AccountDeletionRepository"
    );
    const scenario = await makeScenario("auth-falha");
    await prisma.profile.update({ where: { id: scenario.master.id }, data: { isMaster: true } });

    await expect(
      accountDeletionRepository.softDeleteAccount(
        { profileId: scenario.master.id, actorProfileId: scenario.master.id },
        {
          beforeCommit: async () => {
            throw new Error("Auth indisponível");
          },
        },
      ),
    ).rejects.toThrow("Auth indisponível");

    const lead = await readRowJson("corretor_studio_leads", scenario.leadId);
    expect(dateOf(lead, "deletedAt"), "o lead não pode ir para a lixeira se o login não saiu").toBeNull();
    const profile = await readProfile(scenario.master.id);
    expect(profile?.deletedAt, "o perfil não pode virar tombstone se o login não saiu").toBeNull();
    expect(profile?.email).toBe(scenario.master.email);
    const team = await prisma.$queryRawUnsafe<Array<{ deletedAt: Date | null }>>(
      `SELECT "deletedAt" FROM corretor_studio_teams WHERE id = $1::uuid`,
      scenario.teamId,
    );
    expect(team[0]?.deletedAt ?? null).toBeNull();
  });

  it("operador exclui a própria conta sem lead atribuído: perfil vira tombstone e o e-mail é liberado", async () => {
    const { accountDeletionRepository } = await import(
      "@/app/api/infra/data/repositories/accountDeletion/AccountDeletionRepository"
    );
    const scenario = await makeScenario("operador-conta");
    const extra = await makeActor("operador-conta-extra", "operator");
    await addMember(scenario.teamId, extra.id, "operator", ["SDR"]);

    await accountDeletionRepository.softDeleteAccount(
      { profileId: extra.id, actorProfileId: extra.id },
      { beforeCommit: async () => {} },
    );

    const profile = await readProfile(extra.id);
    expect(profile?.deletedAt).not.toBeNull();
    expect(profile?.email).not.toBe(extra.email);
    const lead = await readRowJson("corretor_studio_leads", scenario.leadId);
    expect(dateOf(lead, "deletedAt"), "o lead do time não muda com a saída de um operador").toBeNull();
  });

  it("exclusão da própria conta zera dados pessoais, documento, endereço, foto, vínculo e tokens do Google; mantém id, nome e cobrança", async () => {
    const { accountDeletionRepository } = await import(
      "@/app/api/infra/data/repositories/accountDeletion/AccountDeletionRepository"
    );
    const scenario = await makeScenario("dados-pessoais");
    const googleConnection = await prisma.googleOAuthConnection.create({
      data: {
        googleEmail: `google-${randomUUID()}@example.test`,
        accessToken: "access-token-secreto",
        refreshToken: "refresh-token-secreto",
        ownerProfileId: scenario.master.id,
      },
      select: { id: true },
    });
    await prisma.profile.update({
      where: { id: scenario.master.id },
      data: {
        isMaster: true,
        phone: "11999990000",
        phoneCountry: "BR",
        whatsappPhoneVerifiedAt: new Date(),
        cpfCnpj: "12345678909",
        postalCode: "01310100",
        address: "Avenida Paulista",
        addressNumber: "1000",
        neighborhood: "Bela Vista",
        complement: "sala 2",
        city: "São Paulo",
        state: "SP",
        profileIconId: "icon-1",
        profileIconUrl: "https://storage.example.test/icon-1.png",
        activeTeamId: scenario.teamId,
        googleConnectionId: googleConnection.id,
        asaasCustomerId: "cus_cobranca_mantida",
      },
    });

    await accountDeletionRepository.softDeleteAccount({
      profileId: scenario.master.id,
      actorProfileId: scenario.master.id,
    });

    const profile = await prisma.$queryRawUnsafe<Array<Record<string, unknown>>>(
      `SELECT to_jsonb(t) AS row FROM corretor_studio_profiles t WHERE t.id = $1::uuid`,
      scenario.master.id,
    );
    const row = (profile[0] as { row: Record<string, unknown> }).row;
    for (const field of [
      "phone",
      "phoneCountry",
      "whatsappPhoneVerifiedAt",
      "cpfCnpj",
      "postalCode",
      "address",
      "addressNumber",
      "neighborhood",
      "complement",
      "city",
      "state",
      "profileIconId",
      "profileIconUrl",
      "activeTeamId",
      "googleConnectionId",
    ]) {
      expect(row[field], `${field} deveria estar zerado`).toBeNull();
    }
    expect(row.fullName, "o nome fica para autoria").toBe(scenario.master.fullName);
    expect(row.asaasCustomerId, "o vínculo de cobrança fica").toBe("cus_cobranca_mantida");
    const connection = await prisma.googleOAuthConnection.findUnique({
      where: { id: googleConnection.id },
      select: { accessToken: true, refreshToken: true },
    });
    expect(connection?.accessToken).toBeNull();
    expect(connection?.refreshToken).toBeNull();
  });

  it("conexão do Google que um usuário do backoffice também usa mantém os tokens", async () => {
    const { accountDeletionRepository } = await import(
      "@/app/api/infra/data/repositories/accountDeletion/AccountDeletionRepository"
    );
    const scenario = await makeScenario("google-compartilhado");
    const connection = await prisma.googleOAuthConnection.create({
      data: {
        googleEmail: `google-${randomUUID()}@example.test`,
        accessToken: "access-token-compartilhado",
        refreshToken: "refresh-token-compartilhado",
        ownerProfileId: scenario.master.id,
      },
      select: { id: true },
    });
    await prisma.profile.update({
      where: { id: scenario.master.id },
      data: { isMaster: true, googleConnectionId: connection.id },
    });
    const staff = await makeScenario("equipe-backoffice");
    const staffUser = await prisma.backofficeUser.create({
      data: {
        profileId: staff.master.id,
        email: `equipe-${randomUUID()}@example.test`,
        googleConnectionId: connection.id,
      },
      select: { id: true },
    });

    try {
      await accountDeletionRepository.softDeleteAccount({
        profileId: scenario.master.id,
        actorProfileId: scenario.master.id,
      });

      const after = await prisma.googleOAuthConnection.findUnique({
        where: { id: connection.id },
        select: { accessToken: true, refreshToken: true },
      });
      expect(after?.accessToken).toBe("access-token-compartilhado");
      expect(after?.refreshToken).toBe("refresh-token-compartilhado");
    } finally {
      await prisma.backofficeUser.delete({ where: { id: staffUser.id } });
      await prisma.googleOAuthConnection.delete({ where: { id: connection.id } });
    }
  });
});
