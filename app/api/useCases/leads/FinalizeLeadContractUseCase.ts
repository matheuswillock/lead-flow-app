import type { ContractType, PortfolioSource, Prisma } from "@prisma/client";
import { Output } from "@/lib/output";
import { invalidateLeadCache, invalidatePortfolioCache } from "@/lib/cache/invalidation";
import { sanitizeDocumentDigits, sanitizeRgCpfDigits } from "@/lib/masks";
import { MAX_DECIMAL_LABEL, MAX_DECIMAL_VALUE } from "@/app/api/v1/leads/DTO/leadValueLimits";
import { syncPortfolioToRadarInline } from "@/app/api/useCases/radar/syncPortfolioToRadarInline";
import { syncFinalizedToRadarInline } from "@/app/api/useCases/radar/syncFinalizedToRadarInline";
import { leadFinalizationRepository } from "@/app/api/infra/data/repositories/leadFinalized/LeadFinalizationRepository";
import type { ILeadFinalizationRepository } from "@/app/api/infra/data/repositories/leadFinalized/ILeadFinalizationRepository";

export interface FinalizeLeadContractInput {
  leadId: string;
  teamId: string;
  /** Perfil autenticado que finaliza o contrato: autor da auditoria. */
  profileId: string;
  body: Record<string, any>;
}

export interface FinalizeLeadContractResult {
  status: 200 | 400 | 404;
  output: Output;
}

type Dependent = { name: string; birthDate: string; parentesco: string; document?: string };

const invalid = (message: string): FinalizeLeadContractResult => ({
  status: 400,
  output: new Output(false, [], [message], null),
});

/**
 * Finaliza o contrato de um lead: valida a entrada, grava tudo numa transação com o autor
 * autenticado e, depois do commit, atualiza caches e sincroniza o Radar.
 */
export class FinalizeLeadContractUseCase {
  constructor(private readonly repository: ILeadFinalizationRepository = leadFinalizationRepository) {}

  async execute(input: FinalizeLeadContractInput): Promise<FinalizeLeadContractResult> {
    const { leadId, teamId, profileId, body } = input;

    const {
      amount,
      startDateAt,
      finalizedDateAt,
      notes,
      closerId,
      contractHolder,
      operadora,
      productName,
      contractFileUrl,
      contractStoragePath,
      dependents,
      source,
      contractType,
    } = body;

    const normalizedContractType: ContractType =
      contractType === "corporate" || contractType === "adhesion" ? contractType : "individual";

    if (!amount || amount <= 0) {
      return invalid("O valor do contrato deve ser maior que zero");
    }

    if (amount > MAX_DECIMAL_VALUE) {
      return invalid(`O valor do contrato deve ser menor que ${MAX_DECIMAL_LABEL}`);
    }

    if (!startDateAt) {
      return invalid("A data de início é obrigatória");
    }

    if (!finalizedDateAt) {
      return invalid("A data de finalização é obrigatória");
    }

    if (!closerId) {
      return invalid("O closer responsável é obrigatório");
    }

    const normalizedSource: PortfolioSource =
      source === "brokerage_transfer" ? "brokerage_transfer" : "crm";

    if (!contractHolder || typeof contractHolder !== "object") {
      return invalid("Os dados do titular do contrato são obrigatórios");
    }

    if (!operadora) {
      return invalid("A operadora é obrigatória");
    }

    const dependentsList: Dependent[] = Array.isArray(dependents) ? dependents : [];

    const holderName = typeof contractHolder.name === "string" ? contractHolder.name.trim() : "";
    const holderRazaoSocial =
      typeof contractHolder.razaoSocial === "string" ? contractHolder.razaoSocial.trim() : "";
    const holderBirthDate = new Date(contractHolder.birthDate);
    const holderDocument = sanitizeRgCpfDigits(
      typeof contractHolder.document === "string" ? contractHolder.document : "",
    );
    const holderCnpj = sanitizeDocumentDigits(
      typeof contractHolder.cnpj === "string" ? contractHolder.cnpj : "",
    );

    if (!holderName) {
      return invalid("O nome do titular é obrigatório");
    }

    if (Number.isNaN(holderBirthDate.getTime())) {
      return invalid("A data de nascimento do titular é obrigatória");
    }

    if (normalizedContractType === "corporate") {
      if (!holderRazaoSocial) {
        return invalid("A Razão Social é obrigatória para contratos Empresariais");
      }
      if (!holderCnpj) {
        return invalid("O CNPJ é obrigatório para contratos Empresariais");
      }
    } else if (!holderDocument) {
      return invalid("O CPF do titular é obrigatório");
    }

    for (const dep of dependentsList) {
      if (!dep.name || !dep.birthDate || !dep.parentesco) {
        return invalid("Cada dependente deve ter nome, data de nascimento e parentesco");
      }
    }

    const lead = await this.repository.findLeadForFinalization(leadId);

    if (!lead || lead.teamId !== teamId) {
      return {
        status: 404,
        output: new Output(false, [], ["Lead não encontrado ou sem permissão no seu time."], null),
      };
    }

    const finalizedDate = new Date(finalizedDateAt);
    const durationInDays = Math.floor(
      (finalizedDate.getTime() - new Date(lead.createdAt).getTime()) / (1000 * 60 * 60 * 24),
    );

    const activityPayload: Prisma.InputJsonValue = {
      previousStatus: lead.status,
      newStatus: "contract_finalized",
      amount,
      startDateAt,
      finalizedDateAt,
      duration: durationInDays,
    };

    const record = await this.repository.finalizeContract(
      {
        leadId,
        teamId,
        amount,
        startDateAt: new Date(startDateAt),
        finalizedDateAt: new Date(finalizedDateAt),
        duration: durationInDays,
        contractType: normalizedContractType,
        notes: notes || null,
        closerId,
        operadora: operadora || null,
        productName: productName || null,
        contractFileUrl: contractFileUrl || null,
        contractStoragePath: contractStoragePath || null,
        holder: {
          name: holderName,
          razaoSocial: holderRazaoSocial || null,
          birthDate: holderBirthDate,
          document: holderDocument,
          cnpj: holderCnpj || null,
        },
        dependents: dependentsList.map((dep) => ({
          name: dep.name,
          birthDate: new Date(dep.birthDate),
          parentesco: dep.parentesco,
          document: dep.document ? sanitizeRgCpfDigits(dep.document) : "",
        })),
        activity: {
          body: `Contrato finalizado no valor de R$ ${amount.toFixed(2)}`,
          payload: activityPayload,
        },
        portfolioSource: normalizedSource,
      },
      { actorProfileId: profileId, source: "app" },
    );

    // Caches e Radar só depois do commit: falha externa não desfaz a venda gravada.
    invalidateLeadCache({ leadId, teamId });
    invalidatePortfolioCache({ teamId, leadId });
    await syncPortfolioToRadarInline(record.portfolioId, teamId);
    await syncFinalizedToRadarInline({ teamId, finalizedId: record.leadFinalized.id });

    return {
      status: 200,
      output: new Output(true, ["Contrato finalizado com sucesso"], [], {
        leadFinalized: record.leadFinalized,
        lead: record.lead,
      }),
    };
  }
}

export const finalizeLeadContractUseCase = new FinalizeLeadContractUseCase();
