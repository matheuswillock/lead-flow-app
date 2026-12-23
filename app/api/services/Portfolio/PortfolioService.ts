import { ActivityType, ContractType, LeadStatus, Prisma, PortfolioSource, RenewalStatus } from '@prisma/client';
import { portfolioRepository } from '@/app/api/infra/data/repositories/portfolio/PortfolioRepository';
import type {
  IPortfolioRepository,
  PortfolioDependentWrite,
  PortfolioDetailWrite,
  PortfolioHolderWrite,
} from '@/app/api/infra/data/repositories/portfolio/IPortfolioRepository';
import { sanitizeDocumentDigits, sanitizeRgCpfDigits } from '@/lib/masks';
import { phoneContactFields } from '@/lib/phone-contact';
import { portfolioProfileName } from './portfolioProfileName';
import type {
  CreatePortfolioEntryPayload,
  CreatePortfolioImportEntryPayload,
  IPortfolioService,
  PortfolioDetailResult,
  PortfolioFilters,
  PortfolioImportConflictLead,
  PortfolioImportTarget,
  PortfolioListResult,
  PortfolioRow,
  UpdatePortfolioData,
  UpdatePortfolioDetailPayload,
} from './IPortfolioService';

function mapToPortfolioRow(entry: {
  id: string;
  teamId: string;
  portfolioStatus: string;
  renewalStatus: RenewalStatus;
  renewalAmount: { toNumber(): number } | null;
  source: PortfolioSource;
  note: string | null;
  lastContactAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  lead: {
    id: string;
    leadCode: string;
    name: string;
    ticket: { toNumber(): number } | null;
    currentValue: { toNumber(): number } | null;
    soldPlan: string | null;
    contractDueDate: Date | null;
    assignee: { id: string; fullName: string | null } | null;
    closer: { id: string; fullName: string | null; deletedAt: Date | null; teamMemberships: { teamId: string }[] } | null;
    LeadFinalized: { operadora: string | null; startDateAt: Date; contractType: ContractType; holder: { razaoSocial: string | null } | null }[];
  };
}): PortfolioRow {
  const ticket = entry.lead.ticket ? entry.lead.ticket.toNumber() : 0;
  const currentValue = entry.lead.currentValue ? entry.lead.currentValue.toNumber() : 0;
  const finalized = entry.lead.LeadFinalized[0] ?? null;
  const displayName =
    finalized?.contractType === ContractType.corporate && finalized.holder?.razaoSocial
      ? finalized.holder.razaoSocial
      : entry.lead.name;
  return {
    portfolioId: entry.id,
    leadId: entry.lead.id,
    leadCode: entry.lead.leadCode,
    leadName: displayName,
    source: entry.source,
    portfolioStatus: entry.portfolioStatus as PortfolioRow['portfolioStatus'],
    renewalStatus: entry.renewalStatus,
    renewalAmount: entry.renewalAmount ? entry.renewalAmount.toNumber() : null,
    note: entry.note,
    lastContactAt: entry.lastContactAt,
    sdr: entry.lead.assignee
      ? { id: entry.lead.assignee.id, name: entry.lead.assignee.fullName ?? '' }
      : null,
    closer: entry.lead.closer
      ? { id: entry.lead.closer.id, name: portfolioProfileName(entry.lead.closer, entry.teamId) }
      : null,
    soldPlan: entry.lead.soldPlan,
    operadora: finalized?.operadora ?? null,
    contractStartDate: finalized?.startDateAt ?? null,
    ticket: entry.lead.ticket ? entry.lead.ticket.toNumber() : null,
    currentValue: entry.lead.currentValue ? entry.lead.currentValue.toNumber() : null,
    saleValue: ticket > 0 ? ticket : currentValue,
    contractDueDate: entry.lead.contractDueDate,
    createdAt: entry.createdAt,
    updatedAt: entry.updatedAt,
  };
}

/** Mesmo valor do lançamento direto na carteira: dias de calendário entre a criação do lead e a venda. */
function directEntryDuration(finalizedDateAt: Date, leadCreatedAt: Date): number {
  return Math.max(0, Math.floor((finalizedDateAt.getTime() - leadCreatedAt.getTime()) / (1000 * 60 * 60 * 24)));
}

export class PortfolioService implements IPortfolioService {
  /** Leituras e gravações passam pelo repositório; cada escrita leva o autor autenticado (ou import). */
  constructor(private readonly repository: IPortfolioRepository = portfolioRepository) {}

  async listPortfolio(filters: PortfolioFilters): Promise<PortfolioListResult> {
    const {
      teamId, profileId, isManager, isCloser,
      portfolioStatuses, sdrIds, closerIds, sources,
      operadoras,
      contractDateStart, contractDateEnd,
      dueDateStart, dueDateEnd,
      documentSearch,
      search,
      page, pageSize,
    } = filters;

    const needsLeadFinalizedJoin = contractDateStart || contractDateEnd || documentSearch || operadoras?.length;

    const accessLeadFilter = {
      ...(isCloser && !isManager ? { closerId: profileId } : {}),
    };

    const where: Prisma.LeadPortfolioWhereInput = {
      teamId,
      ...(portfolioStatuses?.length ? { portfolioStatus: { in: portfolioStatuses } } : {}),
      ...(sources?.length ? { source: { in: sources } } : {}),
      lead: {
        ...accessLeadFilter,
        ...(sdrIds?.length ? { assignedTo: { in: sdrIds } } : {}),
        ...(closerIds?.length && (isManager || !isCloser) ? { closerId: { in: closerIds } } : {}),
        ...(search ? { name: { contains: search, mode: Prisma.QueryMode.insensitive } } : {}),
        ...(dueDateStart || dueDateEnd ? {
          contractDueDate: {
            ...(dueDateStart ? { gte: dueDateStart } : {}),
            ...(dueDateEnd ? { lt: dueDateEnd } : {}),
          },
        } : {}),
        ...(needsLeadFinalizedJoin ? {
          LeadFinalized: {
            some: {
              AND: [
                ...(contractDateStart || contractDateEnd ? [{
                  startDateAt: {
                    ...(contractDateStart ? { gte: contractDateStart } : {}),
                    ...(contractDateEnd ? { lt: contractDateEnd } : {}),
                  },
                }] : []),
                ...(operadoras?.length ? [{
                  operadora: { in: operadoras },
                }] : []),
                ...(documentSearch ? [{
                  OR: [
                    { holder: { document: { contains: documentSearch, mode: Prisma.QueryMode.insensitive } } },
                    { holder: { cnpj: { contains: documentSearch, mode: Prisma.QueryMode.insensitive } } },
                    { dependents: { some: { document: { contains: documentSearch, mode: Prisma.QueryMode.insensitive } } } },
                  ],
                }] : []),
              ],
            },
          },
        } : {}),
      },
    };

    const operadorasBaseWhere: Prisma.LeadFinalizedWhereInput = {
      lead: {
        portfolio: { teamId },
        ...accessLeadFilter,
      },
      operadora: { not: null },
    };

    // Janela de renovação: vencimento já vencido ou em até 90 dias (todos os matches, sem paginação).
    const now = new Date();
    const todayStart = new Date(now);
    todayStart.setHours(0, 0, 0, 0);
    const dueSoonLimit = new Date(now);
    dueSoonLimit.setDate(dueSoonLimit.getDate() + 90);

    const existingLeadWhere = where.lead as Prisma.LeadWhereInput;
    const existingDueDateBounds = existingLeadWhere.contractDueDate as Record<string, unknown> | undefined;
    const renewalWhere: Prisma.LeadPortfolioWhereInput = {
      ...where,
      lead: {
        ...existingLeadWhere,
        contractDueDate: { ...existingDueDateBounds, not: null, lte: dueSoonLimit },
      },
    };

    const [totalRows, entries, operadoraRecords, statsRows, renewalEntries] = await Promise.all([
      this.repository.countEntries(where),
      this.repository.findEntries(where, { skip: (page - 1) * pageSize, take: pageSize }),
      this.repository.findOperadoras(operadorasBaseWhere),
      // Agregados de todos os matches (não apenas a página atual).
      this.repository.findStatsRows(where),
      // Renovações completas de todos os matches dentro da janela.
      this.repository.findEntries(renewalWhere),
    ]);

    const availableOperadoras = operadoraRecords
      .map((operadora) => operadora!)
      .filter(Boolean)
      .sort((a, b) => a.localeCompare(b, 'pt-BR'));

    let totalValue = 0;
    let activeCount = 0;
    let dueSoonCount = 0;
    for (const r of statsRows) {
      const ticket = r.lead.ticket ? r.lead.ticket.toNumber() : 0;
      const currentValue = r.lead.currentValue ? r.lead.currentValue.toNumber() : 0;
      totalValue += ticket > 0 ? ticket : currentValue;
      if (r.portfolioStatus === 'active') activeCount += 1;
      const due = r.lead.contractDueDate;
      if (due && due >= todayStart && due <= dueSoonLimit) dueSoonCount += 1;
    }

    return {
      rows: entries.map(mapToPortfolioRow),
      renewals: renewalEntries.map(mapToPortfolioRow),
      stats: {
        totalClients: totalRows,
        totalValue,
        activeCount,
        dueSoonCount,
      },
      availableOperadoras,
      pagination: {
        page,
        pageSize,
        totalRows,
        totalPages: Math.max(1, Math.ceil(totalRows / pageSize)),
      },
    };
  }

  private async fetchDetailResult(leadId: string): Promise<PortfolioDetailResult> {
    const [entry, finalized, attachments] = await Promise.all([
      this.repository.findEntryWithLead(leadId),
      this.repository.findLatestFinalizedDetail(leadId),
      this.repository.findAttachments(leadId),
    ]);

    if (!entry) throw new Error('Entrada de carteira não encontrada');

    const ticket = entry.lead.ticket ? entry.lead.ticket.toNumber() : 0;
    const currentValue = entry.lead.currentValue ? entry.lead.currentValue.toNumber() : 0;

    const detailDisplayName =
      finalized?.contractType === ContractType.corporate && finalized.holder?.razaoSocial
        ? finalized.holder.razaoSocial
        : entry.lead.name;

    return {
      portfolioId: entry.id,
      leadId: entry.lead.id,
      leadCode: entry.lead.leadCode,
      leadName: detailDisplayName,
      source: entry.source,
      saleValue: ticket > 0 ? ticket : currentValue,
      portfolioStatus: entry.portfolioStatus,
      sdr: entry.lead.assignee ? { id: entry.lead.assignee.id, name: entry.lead.assignee.fullName ?? '' } : null,
      closer: entry.lead.closer
        ? { id: entry.lead.closer.id, name: portfolioProfileName(entry.lead.closer, entry.teamId) }
        : null,
      soldPlan: entry.lead.soldPlan,
      contractDueDate: entry.lead.contractDueDate,
      contractType: finalized?.contractType ?? ContractType.individual,
      contract: finalized
        ? {
            operadora: finalized.operadora ?? null,
            productName: finalized.productName ?? null,
            amount: finalized.amount.toNumber(),
            startDateAt: finalized.startDateAt,
            finalizedDateAt: finalized.finalizedDateAt,
            contractFileUrl: finalized.contractFileUrl ?? null,
            notes: finalized.notes ?? null,
            closerName: finalized.closer ? portfolioProfileName(finalized.closer, entry.teamId) : null,
          }
        : null,
      holder: finalized?.holder
        ? {
            name: finalized.holder.name,
            razaoSocial: finalized.holder.razaoSocial ?? null,
            birthDate: finalized.holder.birthDate,
            document: finalized.holder.document,
            cnpj: finalized.holder.cnpj ?? null,
          }
        : null,
      dependents: (finalized?.dependents ?? []).map((d) => ({
        id: d.id,
        name: d.name,
        birthDate: d.birthDate,
        parentesco: d.parentesco,
        document: d.document ?? null,
      })),
      attachments: attachments.map((a) => ({
        id: a.id,
        fileName: a.fileName,
        fileUrl: a.fileUrl,
        fileType: a.fileType,
        fileSize: a.fileSize,
        uploadedAt: a.uploadedAt,
        uploaderName: a.uploader.fullName ?? null,
      })),
    };
  }

  private async generateLeadCode(name: string): Promise<string> {
    const clean = name.replace(/[^A-Za-zÀ-ÿ]/g, '');
    const firstLetter = (clean[0] || 'L').toUpperCase();
    const lastLetter = (clean[clean.length - 1] || 'D').toUpperCase();

    for (let attempt = 0; attempt < 12; attempt += 1) {
      const digitsLength = 4 + Math.floor(Math.random() * 3);
      const digits = Array.from({ length: digitsLength }, () => Math.floor(Math.random() * 10)).join('');
      const code = `${firstLetter}${digits}${lastLetter}`;
      if (!(await this.repository.leadCodeExists(code))) {
        return code;
      }
    }

    const fallbackDigits = Date.now().toString().slice(-6);
    return `${firstLetter}${fallbackDigits}${lastLetter}`;
  }

  async createPortfolioEntry(
    teamId: string,
    profileId: string,
    data: CreatePortfolioEntryPayload
  ): Promise<PortfolioDetailResult> {
    const startDateAt = new Date(data.startDateAt);
    const finalizedDateAt = new Date(data.finalizedDateAt);
    const holderBirthDate = new Date(data.holder.birthDate);
    const contractDueDate = data.contractDueDate ? new Date(data.contractDueDate) : null;

    if (Number.isNaN(startDateAt.getTime())) {
      throw new Error('Data de início inválida');
    }
    if (Number.isNaN(finalizedDateAt.getTime())) {
      throw new Error('Data de finalização inválida');
    }
    if (Number.isNaN(holderBirthDate.getTime())) {
      throw new Error('Data de nascimento do titular inválida');
    }
    if (contractDueDate && Number.isNaN(contractDueDate.getTime())) {
      throw new Error('Data de vigência inválida');
    }

    const team = await this.repository.findTeamById(teamId);

    if (!team) {
      throw new Error('Time não encontrado');
    }

    const closerMember = await this.repository.findTeamMember(teamId, data.closerId);

    if (!closerMember) {
      throw new Error('Closer inválido para este time');
    }

    const leadCode = await this.generateLeadCode(data.name);
    const amount = Number(data.amount);
    const { leadId } = await this.repository.createEntry(
      {
        lead: {
          managerId: team.masterId,
          teamId,
          leadCode,
          status: LeadStatus.contract_finalized,
          name: data.name.trim(),
          email: data.email.trim(),
          phone: data.phone.trim(),
          ...phoneContactFields(data.phone.trim(), "BR"),
          cnpj: sanitizeDocumentDigits(data.cnpj || '') || null,
          soldPlan: data.soldPlan?.trim() || null,
          contractDueDate,
          ticket: amount,
          currentValue: amount,
          createdBy: profileId,
          updatedBy: profileId,
          closerId: data.closerId,
          activities: {
            create: [
              {
                type: ActivityType.note,
                body: 'Lead criado direto na carteira',
                createdBy: profileId,
              },
              {
                type: ActivityType.status_change,
                body: `Contrato finalizado no valor de R$ ${amount.toFixed(2)}`,
                payload: {
                  previousStatus: LeadStatus.new_opportunity,
                  newStatus: LeadStatus.contract_finalized,
                  amount,
                  startDateAt: data.startDateAt,
                  finalizedDateAt: data.finalizedDateAt,
                },
                createdBy: profileId,
              },
            ],
          },
        },
        finalized: {
          amount,
          startDateAt,
          finalizedDateAt,
          durationOf: (leadCreatedAt) => directEntryDuration(finalizedDateAt, leadCreatedAt),
          contractType: data.contractType,
          notes: data.notes?.trim() || null,
          closerId: data.closerId,
          operadora: data.operadora.trim(),
          productName: data.productName?.trim() || null,
        },
        holder: {
          name: data.holder.name.trim(),
          razaoSocial: data.holder.razaoSocial?.trim() || null,
          birthDate: holderBirthDate,
          document: sanitizeRgCpfDigits(data.holder.document || ''),
          cnpj: sanitizeDocumentDigits(data.holder.cnpj || '') || null,
        },
        dependents: (data.dependents ?? []).map((dep) => ({
          name: dep.name.trim(),
          birthDate: new Date(dep.birthDate),
          parentesco: dep.parentesco.trim(),
          document: sanitizeRgCpfDigits(dep.document || '') || null,
        })),
        portfolio: { teamId, source: data.source },
      },
      { actorProfileId: profileId, source: 'app' },
    );

    return this.fetchDetailResult(leadId);
  }

  async getImportTarget(teamId: string, closerId: string): Promise<PortfolioImportTarget> {
    const team = await this.repository.findTeamById(teamId);

    if (!team) {
      throw new Error('Time não encontrado');
    }

    const closerMember = await this.repository.findTeamMember(teamId, closerId);

    if (!closerMember) {
      throw new Error('Closer inválido para este time');
    }

    return { masterId: team.masterId };
  }

  async findImportConflicts(
    teamId: string,
    emails: string[],
    cnpjs: string[]
  ): Promise<PortfolioImportConflictLead[]> {
    if (emails.length === 0 && cnpjs.length === 0) {
      return [];
    }

    const conditions: Prisma.LeadWhereInput[] = [];
    if (emails.length > 0) conditions.push({ email: { in: emails } });
    if (cnpjs.length > 0) conditions.push({ cnpj: { in: cnpjs } });

    return this.repository.findImportConflicts(teamId, conditions);
  }

  async createPortfolioEntryFromImport(
    teamId: string,
    masterId: string,
    profileId: string,
    data: CreatePortfolioImportEntryPayload
  ): Promise<string> {
    const leadCode = await this.generateLeadCode(data.name);
    const amount = Number(data.amount);

    const { leadId } = await this.repository.createEntry(
      {
        lead: {
          managerId: masterId,
          teamId,
          leadCode,
          status: LeadStatus.contract_finalized,
          name: data.name.trim(),
          email: data.email?.trim() || null,
          phone: data.phone.trim(),
          ...phoneContactFields(data.phone.trim(), "BR"),
          cnpj: sanitizeDocumentDigits(data.cnpj || '') || null,
          contractDueDate: data.contractDueDate ?? null,
          ticket: amount,
          currentValue: amount,
          createdBy: profileId,
          updatedBy: profileId,
          closerId: data.closerId,
          activities: {
            create: [
              {
                type: ActivityType.note,
                body: 'Cliente criado via importação manual na carteira',
                payload: { source: 'import_manual' },
                createdBy: profileId,
              },
              {
                type: ActivityType.status_change,
                body: `Contrato finalizado no valor de R$ ${amount.toFixed(2)}`,
                payload: {
                  previousStatus: LeadStatus.new_opportunity,
                  newStatus: LeadStatus.contract_finalized,
                  amount,
                  startDateAt: data.startDateAt.toISOString(),
                  finalizedDateAt: data.finalizedDateAt.toISOString(),
                },
                createdBy: profileId,
              },
            ],
          },
        },
        finalized: {
          amount,
          startDateAt: data.startDateAt,
          finalizedDateAt: data.finalizedDateAt,
          durationOf: () => 0,
          contractType: data.contractType ?? ContractType.individual,
          notes: data.notes?.trim() || null,
          closerId: data.closerId,
          operadora: data.operadora.trim(),
          productName: data.productName?.trim() || null,
        },
        holder: data.holder
          ? {
              name: data.holder.name.trim(),
              razaoSocial: data.holder.razaoSocial?.trim() || null,
              birthDate: data.holder.birthDate,
              document: sanitizeRgCpfDigits(data.holder.document),
            }
          : null,
        dependents: [],
        portfolio: { teamId, source: data.source },
      },
      // Importação feita por um perfil autenticado: autor é quem importou, origem import.
      { actorProfileId: profileId, source: 'import' },
    );

    return leadId;
  }

  async getPortfolioEntryDetail(
    leadId: string,
    teamId: string,
    profileId: string,
    isManager: boolean,
    isCloser: boolean
  ): Promise<PortfolioDetailResult> {
    const entry = await this.repository.findEntryAccess(leadId);

    if (!entry || entry.teamId !== teamId) {
      throw new Error('Entrada de carteira não encontrada');
    }
    if (isCloser && !isManager && entry.lead.closerId !== profileId) {
      throw new Error('Acesso negado: você só pode visualizar leads da sua própria carteira');
    }

    return this.fetchDetailResult(leadId);
  }

  async updatePortfolioEntryDetail(
    leadId: string,
    teamId: string,
    profileId: string,
    isManager: boolean,
    isCloser: boolean,
    payload: UpdatePortfolioDetailPayload
  ): Promise<PortfolioDetailResult> {
    const entry = await this.repository.findEntryAccess(leadId);

    if (!entry || entry.teamId !== teamId) {
      throw new Error('Entrada de carteira não encontrada');
    }
    if (isCloser && !isManager && entry.lead.closerId !== profileId) {
      throw new Error('Acesso negado: você só pode editar leads da sua própria carteira');
    }

    const finalized = await this.repository.findLatestFinalizedWithDependentIds(leadId);

    const sharedDueDate =
      payload.finalizedDateAt !== undefined
        ? payload.finalizedDateAt
        : payload.contractDueDate;

    // Campos do lead
    const leadPatch: Prisma.LeadUpdateInput = {};
    if (sharedDueDate !== undefined) {
      leadPatch.contractDueDate = sharedDueDate ? new Date(sharedDueDate) : null;
    }
    if (payload.soldPlan !== undefined) leadPatch.soldPlan = payload.soldPlan;

    const write: PortfolioDetailWrite = {
      leadId,
      leadPatch: Object.keys(leadPatch).length > 0 ? leadPatch : null,
      finalized: finalized ? this.buildFinalizedDetailWrite(finalized, payload) : null,
    };

    await this.repository.applyDetailWrite(write, { actorProfileId: profileId, source: 'app' });

    return this.fetchDetailResult(leadId);
  }

  /** Decide o que muda na venda, titular e dependentes; a ordem de gravação fica no repositório. */
  private buildFinalizedDetailWrite(
    finalized: { id: string; dependents: { id: string }[] },
    payload: UpdatePortfolioDetailPayload,
  ): NonNullable<PortfolioDetailWrite['finalized']> {
    const finalizedPatch: Prisma.LeadFinalizedUpdateInput = {};
    if (payload.contractType !== undefined) finalizedPatch.contractType = payload.contractType;
    if (payload.operadora !== undefined) finalizedPatch.operadora = payload.operadora;
    if (payload.productName !== undefined) finalizedPatch.productName = payload.productName;
    if (payload.amount !== undefined) finalizedPatch.amount = payload.amount;
    if (payload.startDateAt) finalizedPatch.startDateAt = new Date(payload.startDateAt);
    if (payload.notes !== undefined) finalizedPatch.notes = payload.notes;
    if (payload.contractFileUrl !== undefined) finalizedPatch.contractFileUrl = payload.contractFileUrl;
    if (payload.contractStoragePath !== undefined) finalizedPatch.contractStoragePath = payload.contractStoragePath;

    let holder: PortfolioHolderWrite = { kind: 'keep' };
    if (payload.holder === null) {
      holder = { kind: 'delete' };
    } else if (payload.holder !== undefined) {
      const holderData = {
        name: payload.holder.name,
        razaoSocial: payload.holder.razaoSocial ?? null,
        birthDate: new Date(payload.holder.birthDate),
        document: payload.holder.document ?? '',
        cnpj: payload.holder.cnpj ?? null,
      };
      holder = {
        kind: 'upsert',
        create: { leadFinalizedId: finalized.id, ...holderData },
        update: holderData,
      };
    }

    let dependentDeleteIds: string[] = [];
    let dependents: PortfolioDependentWrite[] | null = null;
    if (payload.dependents !== undefined) {
      const existingIds = new Set(finalized.dependents.map((d) => d.id));
      const payloadIds = new Set(payload.dependents.filter((d) => d.id).map((d) => d.id!));
      dependentDeleteIds = [...existingIds].filter((id) => !payloadIds.has(id));
      dependents = payload.dependents.map((dep): PortfolioDependentWrite => {
        const depData = {
          name: dep.name,
          birthDate: new Date(dep.birthDate),
          parentesco: dep.parentesco,
          document: dep.document ?? null,
        };
        if (dep.id && existingIds.has(dep.id)) {
          return { kind: 'update', id: dep.id, data: depData };
        }
        return { kind: 'create', data: { leadFinalizedId: finalized.id, ...depData } };
      });
    }

    return {
      id: finalized.id,
      patch: Object.keys(finalizedPatch).length > 0 ? finalizedPatch : null,
      holder,
      dependentDeleteIds,
      dependents,
    };
  }

  async updatePortfolioEntry(
    leadId: string,
    teamId: string,
    profileId: string,
    isManager: boolean,
    isCloser: boolean,
    data: UpdatePortfolioData
  ): Promise<PortfolioRow> {
    const entry = await this.repository.findEntryWithLead(leadId);

    if (!entry || entry.teamId !== teamId) {
      throw new Error('Entrada de carteira não encontrada ou sem permissão');
    }

    if (isCloser && !isManager && entry.lead.closerId !== profileId) {
      throw new Error('Acesso negado: você só pode editar leads da sua própria carteira');
    }

    const willRenew = data.renewalStatus === 'renewed';
    const effectiveRenewalAmount =
      data.renewalAmount !== undefined && data.renewalAmount !== null
        ? data.renewalAmount
        : entry.renewalAmount
          ? entry.renewalAmount.toNumber()
          : null;

    await this.repository.updateEntryAndLead(
      {
        leadId,
        portfolio: {
          ...(data.portfolioStatus !== undefined ? { portfolioStatus: data.portfolioStatus } : {}),
          ...(data.renewalStatus !== undefined ? { renewalStatus: data.renewalStatus } : {}),
          ...(data.renewalAmount !== undefined ? { renewalAmount: data.renewalAmount } : {}),
          ...(data.note !== undefined ? { note: data.note } : {}),
          ...(data.lastContactAt !== undefined ? { lastContactAt: data.lastContactAt } : {}),
          // Ao renovar, o novo valor é aplicado ao contrato e o renewalAmount é consumido.
          ...(willRenew ? { renewalAmount: null } : {}),
        },
        // Renovação com valor aplica o novo valor ao contrato (ticket e valor atual do lead).
        lead:
          willRenew && effectiveRenewalAmount && effectiveRenewalAmount > 0
            ? { ticket: effectiveRenewalAmount, currentValue: effectiveRenewalAmount }
            : null,
      },
      { actorProfileId: profileId, source: 'app' },
    );

    const updated = await this.repository.findEntryWithLead(leadId);

    if (!updated) {
      throw new Error('Entrada de carteira não encontrada ou sem permissão');
    }

    return mapToPortfolioRow(updated);
  }
}

export const portfolioService = new PortfolioService();
