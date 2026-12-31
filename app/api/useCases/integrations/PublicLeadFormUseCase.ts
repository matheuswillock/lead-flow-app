import { Output } from "@/lib/output";
import { ActivityType, LeadStatus, UserFunction } from "@prisma/client";
import { LeadRepository } from "../../infra/data/repositories/lead/LeadRepository";
import { leadActivityRepository } from "../../infra/data/repositories/leadActivity/LeadActivityRepository";
import { publicLeadFormRepository } from "../../infra/data/repositories/publicLeadForm/PublicLeadFormRepository";
import type { IPublicLeadFormRepository, PublicLeadFormMemberRecord } from "../../infra/data/repositories/publicLeadForm/IPublicLeadFormRepository";
import { RegisterNewUserProfile } from "../profiles/ProfileUseCase";
import { LeadUseCase } from "../leads/LeadUseCase";
import { leadScheduleService } from "../../services/leadSchedule/LeadScheduleService";
import { healthPlanService } from "../../services/healthPlans/HealthPlanService";
import type { CreateLeadRequest } from "../../v1/leads/DTO/requestToCreateLead";
import type { PublicLeadFormRequest } from "../../v1/integrations/lead-form/DTO/requestPublicLeadForm";
import type {
  IPublicLeadFormUseCase,
  PublicLeadFormCreateOptions,
  PublicLeadFormOriginContext,
} from "./IPublicLeadFormUseCase";
import { teamLeadFormSettingsUseCase, type TeamFeatureChecker } from "../teamLeadFormSettings/TeamLeadFormSettingsUseCase";
import { featureAccessService } from "@/app/api/services/featureAccess/FeatureAccessService";
import { FEATURE_SLUGS } from "@/lib/features/feature-slugs";
import { DEFAULT_TZ, resolveTimezone } from "@/lib/dates";
import { calendarAvailabilityService } from "@/app/api/services/calendarAvailability/CalendarAvailabilityService";
import { getPreScheduleSlotsPayload } from "../../services/preSchedule/PreScheduleSlotService";
import { leadCustomFieldService } from "../../services/leadCustomField/LeadCustomFieldService";
import { mapLeadCustomFieldDefinitionToDTO } from "../../infra/data/repositories/leadCustomField/ILeadCustomFieldRepository";
import { validateLeadCustomFieldsPayload } from "@/lib/leadCustomFields/schema";
import { buildStudioActivityData } from "@/lib/studio-feed-identity";

// SPEC 40 DA2 (V8): a rota pública nunca confirma se o lead já existia.
// Duplicata por telefone (`requiresDuplicateConfirmation`), e-mail ou CNPJ
// (mensagens abaixo, vindas de `LeadUseCase.createLeadInternal`) recebem a
// MESMA resposta de um lead novo — sem id, nome, telefone, e-mail, CNPJ ou
// status do lead existente. D25 (decidida pelo owner em 22/09): o
// tratamento interno registra uma atividade "Novo envio pelo formulário
// público" no lead existente (ver `recordDuplicateSubmissionActivity`) —
// nenhum lead novo é criado, e a resposta pública continua idêntica à de um
// lead novo.
// SPEC 40 R40-1: exportado — `lead-form/route.ts` usa a MESMA constante para
// forçar essa mensagem (e `result: null`) em QUALQUER resposta 201, sucesso
// ou duplicata. O `Output.result` de um lead criado com sucesso
// (`LeadUseCase.createLead`) inclui `manager`/`assignee`/`closer` com
// e-mail — nunca deixar isso sair pela rota pública, mesmo sem duplicata.
export const PUBLIC_LEAD_FORM_NEUTRAL_SUCCESS_MESSAGE = "Lead cadastrado com sucesso!";
// SPEC 40 R40-3: string matching é defesa em profundidade, não a fonte da
// verdade — o discriminador tipado `isDuplicateConflict`/
// `requiresDuplicateConfirmation` no `result` (ver `isDuplicateLeadOutcome`)
// é quem decide. Esta lista cobre o texto real hoje emitido por
// `LeadUseCase.createLeadInternal`, incluindo as duas variantes sem acento
// do catch de unique constraint (`:` sem "Já"/"únicos" — texto pré-existente
// naquele arquivo, fora do escopo desta SPEC corrigir a acentuação).
const PUBLIC_LEAD_FORM_DUPLICATE_MESSAGE_PREFIXES = [
  "Já existe um lead com este CNPJ neste time",
  "Já existe um lead com este e-mail neste time",
  "Já existe um lead com estes dados neste time",
  "Possível lead duplicado neste time",
  "Ja existe um lead com este e-mail",
  "Ja existe um lead com este CNPJ",
  "Ja existe um lead com estes dados unicos",
];

const leadRepository = new LeadRepository();
const profileUseCase = new RegisterNewUserProfile();
const leadUseCase = new LeadUseCase(leadRepository, profileUseCase);

type PublicIntegrationAccess = {
  supabaseId: string;
  profileId: string;
  managerId: string;
  teamId: string;
  teamName: string;
  timezone: string;
};

type TeamMemberSnapshot = PublicLeadFormMemberRecord;

export class PublicLeadFormUseCase implements IPublicLeadFormUseCase {
  constructor(
    private readonly repository: IPublicLeadFormRepository = publicLeadFormRepository,
    private readonly features: TeamFeatureChecker = featureAccessService,
  ) {}

  /**
   * O destino interno `/{supabaseId}/whatsapp` só existe quando o link identifica o usuário; no link
   * só com o time, o envio segue pelo wa.me. Falha na consulta também mantém o wa.me.
   */
  private async resolveWhatsAppStudioEnabled(teamId: string, legacySupabaseId?: string): Promise<boolean> {
    if (!legacySupabaseId) return false;
    try {
      return await this.features.hasTeamFeatureAccess({ teamId, featureSlug: FEATURE_SLUGS.WHATSAPP });
    } catch (error) {
      console.error("[PublicLeadFormUseCase] Erro ao consultar o WhatsApp Studio do time:", error);
      return false;
    }
  }

  private async canCreateTransferLead(teamId: string): Promise<boolean> {
    return this.repository.hasTransferRoutes(teamId);
  }

  private async validateMemberFunctionForTeam(
    teamId: string,
    profileId: string,
    requiredFunction: UserFunction,
    invalidMessage: string
  ): Promise<Output | null> {
    const functions = await this.repository.findMemberFunctions(teamId, profileId);

    if (!functions || !functions.includes(requiredFunction)) {
      return new Output(false, [], [invalidMessage], null);
    }

    return null;
  }

  private async validateCloserForTeam(teamId: string, closerId: string): Promise<Output | null> {
    return this.validateMemberFunctionForTeam(
      teamId,
      closerId,
      UserFunction.CLOSER,
      "Closer inválido para o time informado."
    );
  }

  private async validateSdrForTeam(teamId: string, sdrId: string): Promise<Output | null> {
    return this.validateMemberFunctionForTeam(
      teamId,
      sdrId,
      UserFunction.SDR,
      "SDR inválido para o time informado."
    );
  }

  private async resolvePublicIntegrationAccess(
    teamId: string,
    legacySupabaseId?: string
  ): Promise<{ access?: PublicIntegrationAccess; output?: Output }> {
    const team = await this.repository.findTeamAccess(teamId);

    if (!team) {
      return {
        output: new Output(false, [], ["Time não encontrado"], null),
      };
    }

    let actorProfileId = team.master.id;
    let actorSupabaseId = team.master.supabaseId;

    if (legacySupabaseId) {
      const legacyProfile = await this.repository.findProfileBySupabaseId(legacySupabaseId);

      if (!legacyProfile) {
        return { output: new Output(false, [], ["Usuário não encontrado"], null) };
      }

      const hasAccess =
        legacyProfile.id === team.masterId ||
        await this.repository.isTeamMember(team.id, legacyProfile.id);

      if (!hasAccess) {
        return {
          output: new Output(false, [], ["Time não encontrado ou usuário não pertence ao time"], null),
        };
      }

      actorProfileId = legacyProfile.id;
      actorSupabaseId = legacySupabaseId;
    }

    if (!actorSupabaseId) {
      return { output: new Output(false, [], ["Master não identificado"], null) };
    }

    return {
        access: {
          supabaseId: actorSupabaseId,
          profileId: actorProfileId,
          managerId: team.masterId,
          teamId: team.id,
          teamName: team.name,
          timezone: resolveTimezone(team.master.timezone),
        },
      };
  }

  private async listTeamMembersSnapshot(teamId: string): Promise<TeamMemberSnapshot[]> {
    return this.repository.listTeamMembers(teamId);
  }

  private mapMembersToAssignableOptions(members: TeamMemberSnapshot[]) {
    return members
      .map((member) => ({
        id: member.profile.id,
        // SPEC 40 DA3/T-40.5 (V8): sem fallback para e-mail — nome de
        // exibição no bootstrap público nunca pode virar um e-mail de membro.
        name: member.profile.fullName || "Membro do time",
        avatarImageUrl: member.profile.profileIconUrl || "",
      }))
      .sort((a, b) => a.name.localeCompare(b.name, "pt-BR", { sensitivity: "base" }));
  }

  // SPEC 40 DA3/T-40.5 (V8): removido `mapMembersToGuestCandidates` — devolvia
  // e-mail de qualquer membro do time (não só closer/SDR) no bootstrap
  // público, sem autenticação. O seletor "Adicionar membros do time" no
  // formulário foi removido junto (`SchedulingSection.tsx`); o campo de
  // convidados manual por e-mail continua funcionando. Restringir convidados
  // a membros do time (D11) é da A-E3, bloqueada por [[13]].

  /**
   * SPEC 40 DA2/T-40.3/T-40.4/R40-3 (V8): decide se o `Output` de
   * `leadUseCase.createLead` é uma rejeição por duplicata (telefone via
   * `requiresDuplicateConfirmation`, e-mail/CNPJ via `isDuplicateConflict` —
   * ambos discriminadores tipados vindos de `LeadUseCase.ts`) — caso em que
   * a resposta pública precisa ser neutralizada antes de sair daqui. O
   * casamento de mensagem é só defesa em profundidade: um discriminador
   * ausente por engano em algum retorno futuro de `LeadUseCase` não deixa a
   * checagem inteira sem rede.
   */
  private isDuplicateLeadOutcome(output: Output): boolean {
    const result = output.result as
      | { requiresDuplicateConfirmation?: boolean; isDuplicateConflict?: boolean }
      | null;
    if (result?.requiresDuplicateConfirmation === true) return true;
    if (result?.isDuplicateConflict === true) return true;
    return output.errorMessages.some((message) =>
      PUBLIC_LEAD_FORM_DUPLICATE_MESSAGE_PREFIXES.some((prefix) => message.startsWith(prefix))
    );
  }

  private buildNeutralAcceptedResponse(): Output {
    return new Output(true, [PUBLIC_LEAD_FORM_NEUTRAL_SUCCESS_MESSAGE], [], null);
  }

  private extractExistingLeadId(output: Output): string | null {
    const result = output.result as
      | { existingLeadId?: string | null; duplicateCandidates?: Array<{ id?: string }> }
      | null;
    return result?.existingLeadId ?? result?.duplicateCandidates?.[0]?.id ?? null;
  }

  /**
   * SPEC 40 D25 (decidida pelo owner em 22/09): quando o envio público bate
   * num lead existente, nenhum lead novo é criado e a resposta pública
   * continua neutra — mas o time precisa saber que houve um novo envio.
   * Registra uma atividade "Studio" (sem autor humano) no lead existente,
   * com os dados enviados e a origem (mesmo formato de
   * `originContext.payload` usado na criação de um lead novo por este
   * formulário, ver `createPublicLead`). Best-effort: se a gravação falhar,
   * loga e segue — nunca derruba a resposta neutra por causa disso.
   */
  private async recordDuplicateSubmissionActivity(
    existingLeadId: string,
    data: PublicLeadFormRequest,
    originContext?: PublicLeadFormOriginContext
  ): Promise<void> {
    try {
      await leadActivityRepository.create({
        leadId: existingLeadId,
        ...buildStudioActivityData({
          type: ActivityType.note,
          body: "Novo envio pelo formulário público",
          payload: {
            kind: "duplicate_submission",
            channel: "public_lead_form",
            submittedData: {
              name: data.name,
              email: data.email ?? null,
              phone: data.phone,
              cnpj: data.cnpj ?? null,
              currentHealthPlan: data.currentHealthPlan ?? null,
              notes: data.notes ?? null,
            },
            origin: originContext
              ? {
                  source: originContext.source,
                  utm: {
                    source: originContext.utmSource ?? null,
                    medium: originContext.utmMedium ?? null,
                    campaign: originContext.utmCampaign ?? null,
                    content: originContext.utmContent ?? null,
                    term: originContext.utmTerm ?? null,
                  },
                  landingUrl: originContext.landingUrl ?? null,
                  referrer: originContext.referrer ?? null,
                  userAgent: originContext.userAgent ?? null,
                  ip: originContext.ip ?? null,
                  submittedAt: originContext.submittedAt ?? new Date().toISOString(),
                }
              : null,
          },
        }),
      });
    } catch (error) {
      console.error(
        "[PublicLeadFormUseCase] Erro ao registrar atividade de envio duplicado no lead existente:",
        error
      );
    }
  }

  async createPublicLead(
    data: PublicLeadFormRequest,
    originContext?: PublicLeadFormOriginContext,
    options?: PublicLeadFormCreateOptions
  ): Promise<Output> {
    try {
      const { teamId, supabaseId } = data;

      const accessResult = await this.resolvePublicIntegrationAccess(teamId, supabaseId);
      if (accessResult.output) {
        return accessResult.output;
      }
      const access = accessResult.access as PublicIntegrationAccess;

      const sdrValidationOutput = await this.validateSdrForTeam(access.teamId, data.assignedTo);
      if (sdrValidationOutput) {
        return sdrValidationOutput;
      }

      if (data.closerId) {
        const closerValidationOutput = await this.validateCloserForTeam(access.teamId, data.closerId);
        if (closerValidationOutput) {
          return closerValidationOutput;
        }
      }

      if (data.isTransfer === true && !data.saveAsDraft) {
        const canTransfer = await this.canCreateTransferLead(access.teamId);
        if (!canTransfer) {
          return new Output(false, [], ["Transferência indisponível para este time."], null);
        }

      }

      const saveAsDraft = data.saveAsDraft === true;
      const publicCustomFieldDefinitions = await leadCustomFieldService.listActivePublicDefinitionsByTeamId(
        access.teamId
      );
      const publicCustomFieldDtos = publicCustomFieldDefinitions.map(mapLeadCustomFieldDefinitionToDTO);
      if (publicCustomFieldDtos.length > 0 || data.customFields) {
        const customFieldsValidation = validateLeadCustomFieldsPayload(
          publicCustomFieldDtos,
          data.customFields ?? {},
          !saveAsDraft
        );
        if (!customFieldsValidation.success) {
          return new Output(false, [], customFieldsValidation.errors, null);
        }
      }
      const allowedCustomFieldKeys = new Set(publicCustomFieldDtos.map((definition) => definition.key));
      const sanitizedCustomFields = data.customFields
        ? Object.fromEntries(
            Object.entries(data.customFields).filter(([key]) => allowedCustomFieldKeys.has(key))
          )
        : undefined;

      const hasMeetingData =
        !saveAsDraft && !data.isTransfer && !!(data.closerId && data.meetingDate && data.meetingTitle);
      const createLeadData: CreateLeadRequest = {
        name: data.name,
        email: data.email,
        phone: data.phone,
        phoneCountry: data.phoneCountry ?? "BR",
        cnpj: data.cnpj,
        age: data.age,
        currentHealthPlan: data.currentHealthPlan,
        currentValue: data.currentValue,
        referenceHospital: data.referenceHospital,
        currentTreatment: data.currentTreatment,
        notes: data.notes,
        assignedTo: data.assignedTo,
        closerId: data.isTransfer === true ? undefined : data.closerId,
        meetingDate: data.meetingDate,
        meetingTitle: data.meetingTitle,
        meetingNotes: data.meetingNotes,
        meetingLink: undefined,
        ticket: undefined,
        contractDueDate: undefined,
        soldPlan: undefined,
        isTransfer: data.isTransfer === true,
        saveAsDraft,
        customFields:
          sanitizedCustomFields && Object.keys(sanitizedCustomFields).length > 0
            ? sanitizedCustomFields
            : undefined,
        status: saveAsDraft
          ? null
          : hasMeetingData
            ? LeadStatus.scheduled
            : LeadStatus.new_opportunity,
        originChannel: "legacy_public_widget",
      };

      const leadOutput = await leadUseCase.createLead(
        access.supabaseId,
        createLeadData,
        access.teamId,
        originContext
          ? {
              authorAsStudio: true,
              body: "Lead criado via formulário público",
              payload: {
                kind: "lead_creation",
                channel: "public_lead_form",
                source: originContext.source,
                utm: {
                  source: originContext.utmSource ?? null,
                  medium: originContext.utmMedium ?? null,
                  campaign: originContext.utmCampaign ?? null,
                  content: originContext.utmContent ?? null,
                  term: originContext.utmTerm ?? null,
                },
                landingUrl: originContext.landingUrl ?? null,
                referrer: originContext.referrer ?? null,
                userAgent: originContext.userAgent ?? null,
                ip: originContext.ip ?? null,
                submittedAt: originContext.submittedAt ?? new Date().toISOString(),
              },
            }
          : undefined,
        { autoScheduleMeeting: false, origin: { source: "public_form", actorProfileId: null } }
      );

      if (!leadOutput.isValid) {
        // SPEC 40 DA2/T-40.3/T-40.4 (V8): duplicata (telefone, e-mail ou
        // CNPJ) recebe a MESMA resposta pública de um lead novo. NUNCA
        // repassar `leadOutput` inteiro aqui para esse caso — ele carrega
        // `duplicateCandidates` (id, nome, telefone, e-mail, status).
        if (this.isDuplicateLeadOutcome(leadOutput)) {
          // SPEC 40 D25 (decidida pelo owner em 22/09): nenhum lead novo
          // nasce, a resposta pública é neutra, mas o lead existente recebe
          // uma atividade registrando o novo envio.
          const existingLeadId = this.extractExistingLeadId(leadOutput);
          console.info(
            "[PublicLeadFormUseCase] Envio público neutralizado — duplicata bloqueada por dentro, atividade registrada no lead existente (D25)",
            { teamId: access.teamId, existingLeadId }
          );
          if (existingLeadId) {
            await this.recordDuplicateSubmissionActivity(existingLeadId, data, originContext);
            options?.onLeadResolved?.(existingLeadId, { duplicate: true });
          }
          return this.buildNeutralAcceptedResponse();
        }
        return leadOutput;
      }

      const createdLead = leadOutput.result as { id?: string; leadCode?: string | null } | null;
      if (createdLead?.id) options?.onLeadResolved?.(createdLead.id, { duplicate: false });

      if (hasMeetingData && createdLead?.id) {
        try {
          const sdrEmail = await this.repository.findProfileEmail(data.assignedTo);

          const scheduleOutput = await leadScheduleService.createSchedule({
            audit: { actorProfileId: null, source: "public_form" },
            leadId: createdLead.id,
            leadName: data.name,
            leadEmail: data.email || null,
            leadStatus: LeadStatus.scheduled,
            leadManagerId: access.managerId,
            leadAssignedTo: data.assignedTo,
            leadAssigneeEmail: sdrEmail,
            leadCurrentCloserId: null,
            leadCode: createdLead.leadCode || null,
            closerId: data.closerId!,
            teamId: access.teamId,
            reservationSource: "public_form",
            meetingDate: data.meetingDate!,
            meetingTitle: data.meetingTitle!,
            meetingNotes: data.meetingNotes,
            extraGuests: data.extraGuests,
            createdByProfileId: access.profileId,
            transitionStatusToScheduled: false,
            authorAsStudio: true,
          });

          if (!scheduleOutput.isValid) {
            return new Output(
              true,
              ["Lead cadastrado com sucesso, mas houve um problema ao agendar a reunião."],
              scheduleOutput.errorMessages,
              leadOutput.result
            );
          }

          return new Output(
            true,
            ["Lead cadastrado e reunião agendada com sucesso!"],
            [],
            { ...leadOutput.result, schedule: scheduleOutput.result }
          );
        } catch (scheduleError) {
          console.error("[PublicLeadFormUseCase] Erro ao agendar reunião após criar lead:", scheduleError);
          return new Output(
            true,
            ["Lead cadastrado com sucesso, mas houve um problema ao agendar a reunião."],
            [],
            leadOutput.result
          );
        }
      }

      return new Output(true, ["Lead cadastrado com sucesso!"], [], leadOutput.result);
    } catch (error) {
      console.error("[PublicLeadFormUseCase] Erro ao criar lead público:", error);

      if (error instanceof Error) {
        const normalizedError = error.message.toLowerCase();
        if (normalizedError.includes("unique constraint")) {
          // SPEC 40 DA2/T-40.4 (V8): mesma neutralização quando a duplicata só
          // aparece como conflito de índice único do Postgres (corrida entre
          // o pre-check em `LeadUseCase` e o insert) — nunca devolver "Já
          // existe um lead com..." para quem preenche o formulário público.
          // D25: sem `leadOutput.result` aqui (é uma exceção crua, não um
          // `Output`), não há como resolver o lead existente pra registrar
          // atividade sem uma consulta extra — e este caminho é, na prática,
          // inatingível hoje: `LeadUseCase.createLeadInternal` já captura o
          // P2002 internamente e nunca deixa a exceção chegar até aqui (ver
          // `LeadUseCase.ts` catch em `createLeadInternal`, que já resolve e
          // registra `existingLeadId`). Mantido como rede de segurança.
          return this.buildNeutralAcceptedResponse();
        }
      }

      return new Output(false, [], ["Erro interno do servidor"], null);
    }
  }

  async getPublicFormBootstrap(teamId: string, legacySupabaseId?: string): Promise<Output> {
    try {
      const accessResult = await this.resolvePublicIntegrationAccess(teamId, legacySupabaseId);
      if (accessResult.output) {
        return accessResult.output;
      }

      const access = accessResult.access as PublicIntegrationAccess;
      const [healthPlanOptions, teamMembers, transferRoutesCount, publicCustomFieldDefinitions, leadFormSettings, whatsAppStudioEnabled] =
        await Promise.all([
        healthPlanService.listOptions(),
        this.listTeamMembersSnapshot(access.teamId),
        this.repository.hasTransferRoutes(access.teamId),
        leadCustomFieldService.listActivePublicDefinitionsByTeamId(access.teamId),
        // A cotação é opcional: se a leitura falhar, o formulário abre sem a aba, nunca quebra.
        teamLeadFormSettingsUseCase.resolve(access.teamId).catch((error) => {
          console.error("[PublicLeadFormUseCase] Erro ao ler a configuração de cotação do formulário:", error);
          return null;
        }),
        this.resolveWhatsAppStudioEnabled(access.teamId, legacySupabaseId),
      ]);

      const healthPlans = healthPlanOptions.map((option) => ({
        id: option.id,
        name: option.name,
      }));
      const closers = this.mapMembersToAssignableOptions(
        teamMembers.filter((member) => member.functions.includes(UserFunction.CLOSER))
      );
      const sdrs = this.mapMembersToAssignableOptions(
        teamMembers.filter((member) => member.functions.includes(UserFunction.SDR))
      );

      return new Output(true, [], [], {
        teamName: access.teamName,
        healthPlans,
        closers,
        sdrs,
        timezone: access.timezone,
        hasTransferTargets: transferRoutesCount,
        customFieldDefinitions: publicCustomFieldDefinitions.map(mapLeadCustomFieldDefinitionToDTO),
        quoteEnabled: leadFormSettings?.quoteEnabled ?? false,
        whatsAppStudioEnabled,
      });
    } catch (error) {
      console.error("[PublicLeadFormUseCase] Erro ao carregar bootstrap do formulário público:", error);
      return new Output(false, [], ["Erro ao carregar dados iniciais do formulário"], null);
    }
  }

  async getTeamClosers(teamId: string, legacySupabaseId?: string): Promise<Output> {
    try {
      const accessResult = await this.resolvePublicIntegrationAccess(teamId, legacySupabaseId);
      if (accessResult.output) {
        return accessResult.output;
      }

      const access = accessResult.access as PublicIntegrationAccess;
      const teamMembers = await this.listTeamMembersSnapshot(access.teamId);
      const closers = this.mapMembersToAssignableOptions(
        teamMembers.filter((member) => member.functions.includes(UserFunction.CLOSER))
      );

      return new Output(true, [], [], { closers });
    } catch (error) {
      console.error("[PublicLeadFormUseCase] Erro ao listar closers do time:", error);
      return new Output(false, [], ["Erro ao listar closers do time"], null);
    }
  }

  async getCloserAvailability(
    teamId: string,
    closerId: string,
    date: string,
    legacySupabaseId?: string,
    _slotMinutes?: number,
  ): Promise<Output> {
    try {
      const accessResult = await this.resolvePublicIntegrationAccess(teamId, legacySupabaseId);
      if (accessResult.output) {
        return accessResult.output;
      }

      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        return new Output(false, [], ["Formato de data inválido. Use YYYY-MM-DD."], null);
      }

      const access = accessResult.access as PublicIntegrationAccess;
      const availability = await calendarAvailabilityService.getAvailability({
        teamId: access.teamId,
        requestedCloserIds: [closerId],
        date,
        userTimezone: access.timezone || DEFAULT_TZ,
      });

      return new Output(true, [], [], availability);
    } catch (error) {
      console.error("[PublicLeadFormUseCase] Erro ao buscar disponibilidade:", error);
      return new Output(false, [], ["Erro interno do servidor"], null);
    }
  }

  async getPreScheduleSlots(teamId: string, date: string, legacySupabaseId?: string): Promise<Output> {
    try {
      const accessResult = await this.resolvePublicIntegrationAccess(teamId, legacySupabaseId);
      if (accessResult.output) {
        return accessResult.output;
      }

      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        return new Output(false, [], ["Formato de data inválido. Use YYYY-MM-DD."], null);
      }

      const access = accessResult.access as PublicIntegrationAccess;

      const payload = await getPreScheduleSlotsPayload(access.teamId, date, access.timezone);

      return new Output(true, [], [], payload);
    } catch (error) {
      console.error("[PublicLeadFormUseCase] Erro ao buscar slots de pré-agendamento:", error);
      return new Output(false, [], ["Erro interno do servidor"], null);
    }
  }
}

export const publicLeadFormUseCase = new PublicLeadFormUseCase();
