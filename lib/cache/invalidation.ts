import "server-only";

import { revalidateTag } from "next/cache";
import { cacheTags } from "@/lib/cache/cacheTags";

type RevalidateProfile = Parameters<typeof revalidateTag>[1];

function revalidateDefinedTags(
  tags: Array<string | null | undefined>,
  profile: RevalidateProfile = "max",
) {
  for (const tag of tags) {
    if (!tag) continue;

    try {
      revalidateTag(tag, profile);
    } catch (error) {
      // Fora de um work store do Next (scripts CLI, seeds, workers) o revalidateTag
      // lanca "Invariant: static generation store missing". Nesses contextos nao existe
      // Data Cache para invalidar, entao ignorar e o comportamento correto — e uma tag
      // que falha nao pode abortar as seguintes.
      console.warn(`[CacheInvalidation] revalidateTag ignorado fora de request: ${tag}`, error);
    }
  }
}

type LeadCacheInput = {
  leadId: string;
  teamId: string;
  previousTeamId?: string | null;
};

function leadCacheTags(input: LeadCacheInput) {
  const teamTags = [input.teamId, input.previousTeamId]
    .filter((teamId): teamId is string => Boolean(teamId))
    .flatMap((teamId) => [
      cacheTags.teamLeads(teamId),
      // Uma alteracao de lead pode mover meetingDate, que e exatamente o que o
      // calendario renderiza — por isso teamCalendar entra junto de teamLeads.
      cacheTags.teamCalendar(teamId),
      cacheTags.teamDashboard(teamId),
      cacheTags.teamPerformance(teamId),
    ]);

  return [cacheTags.lead(input.leadId), cacheTags.leadDetails(input.leadId), ...teamTags];
}

function leadFullCacheTags(input: LeadCacheInput) {
  return [
    ...leadCacheTags(input),
    cacheTags.leadActivities(input.leadId),
    cacheTags.leadSchedules(input.leadId),
  ];
}

export function invalidateLeadCache(input: LeadCacheInput) {
  revalidateDefinedTags(leadCacheTags(input));
}

export function invalidateLeadFullCache(input: LeadCacheInput) {
  revalidateDefinedTags(leadFullCacheTags(input));
}

/**
 * Invalida o lead restaurado da lixeira com expiracao imediata das mesmas tags de
 * `invalidateLeadFullCache`. Com o perfil "max" a leitura seguinte ainda recebe a
 * lista antiga (o lead nao aparece no funil na primeira abertura); com `expire: 0`
 * a entrada e descartada na hora.
 */
export function invalidateRestoredLeadCache(input: LeadCacheInput) {
  revalidateDefinedTags(leadFullCacheTags(input), { expire: 0 });
}

export function invalidateTeamCalendarCache(input: { teamId: string; leadId?: string | null }) {
  revalidateDefinedTags([
    cacheTags.teamCalendar(input.teamId),
    // Agendar/reagendar grava `meetingDate` na propria linha do Lead, que a
    // variante de board do cache de listagem serve. A simetria com
    // `invalidateLeadCache` (que ja derruba teamCalendar) tem que valer nos
    // dois sentidos, senao o board mostra horario velho ate o TTL.
    cacheTags.teamLeads(input.teamId),
    cacheTags.teamDashboard(input.teamId),
    cacheTags.teamPerformance(input.teamId),
    input.leadId ? cacheTags.lead(input.leadId) : null,
    input.leadId ? cacheTags.leadDetails(input.leadId) : null,
    input.leadId ? cacheTags.leadSchedules(input.leadId) : null,
  ]);
}

export function invalidatePortfolioCache(input: { teamId: string; leadId?: string | null }) {
  revalidateDefinedTags([
    cacheTags.portfolio(input.teamId),
    input.leadId ? cacheTags.portfolioDetail(input.leadId) : null,
  ]);
}

export function invalidateAccountAccessStatusCache(input: { accountMasterId: string }) {
  revalidateDefinedTags([cacheTags.accountAccessStatus(input.accountMasterId)]);
}

export function invalidateFeatureAccessCache(input: {
  profileId?: string | null;
  managerId?: string | null;
}) {
  revalidateDefinedTags([
    input.profileId ? cacheTags.featureAccessProfile(input.profileId) : null,
    input.managerId ? cacheTags.featureAccessOwner(input.managerId) : null,
    cacheTags.backofficeFeatures(),
  ]);
}

export function invalidateTeamMembersCache(input: { teamId: string }) {
  revalidateDefinedTags([cacheTags.teamMembers(input.teamId)]);
}

/**
 * Invalida o bootstrap do formulario publico.
 *
 * Só e necessario para os dados que o bootstrap cacheia e que NAO estao cobertos
 * pelas tags co-declaradas em getCachedPublicFormBootstrap (`healthPlans` e
 * `teamMembers`): definicoes de campos customizados, rotas de transferencia
 * (`hasTransferTargets`), nome do time e timezone do master.
 */
export function invalidatePublicFormBootstrapCache(input: { teamId: string }) {
  revalidateDefinedTags([cacheTags.publicFormBootstrap(input.teamId)]);
}

/**
 * Invalida a resolucao de dominio de formularios por hostname. Chamado nas
 * mutacoes de connect/disconnect/verify e no cron de reconciliacao — o serving
 * publico (app/forms/[publicId]) le esse cache para a guarda de tenancy.
 */
export function invalidateTeamFormDomainCache(input: { hostname: string }) {
  revalidateDefinedTags([cacheTags.teamFormDomain(input.hostname)]);
}

export function invalidateTeamStudioDomainCache(input: { hostname: string }) {
  revalidateDefinedTags([cacheTags.teamStudioDomain(input.hostname)]);
}

export function invalidateHealthPlansCache() {
  revalidateDefinedTags([cacheTags.healthPlans()]);
}

export function invalidateBackofficeFeaturesCache() {
  revalidateDefinedTags([cacheTags.backofficeFeatures()]);
}

export function invalidateProfileBootstrapCache(input: {
  supabaseId: string;
  subscriptionIdentifier?: string | null;
}) {
  revalidateDefinedTags([
    cacheTags.profileBySupabaseId(input.supabaseId),
    cacheTags.userTeams(input.supabaseId),
    input.subscriptionIdentifier
      ? cacheTags.subscriptionCheck(input.subscriptionIdentifier)
      : null,
  ]);
}

export function invalidateUserTeamsCache(input: { supabaseId: string }) {
  revalidateDefinedTags([cacheTags.userTeams(input.supabaseId)]);
}

export function invalidateOperationalAccessCache(input: {
  profileId: string;
  teamId?: string | null;
}) {
  revalidateDefinedTags([cacheTags.operationalAccess(input.profileId, input.teamId)]);
}

export function invalidateTeamStatusRulesCache(input: { teamId: string }) {
  revalidateDefinedTags([cacheTags.teamStatusRules(input.teamId)]);
}

export function invalidateLeadStatusTransitionFieldRulesCache() {
  revalidateDefinedTags([cacheTags.leadStatusTransitionFieldRules()]);
}

export function invalidateLeadStatusTransitionGatesCache() {
  revalidateDefinedTags([cacheTags.leadStatusTransitionGates()]);
}

export function invalidateTeamLeadsCache(input: { teamId: string }) {
  revalidateDefinedTags([
    cacheTags.teamLeads(input.teamId),
    cacheTags.teamDashboard(input.teamId),
    cacheTags.teamPerformance(input.teamId),
  ]);
}

export function invalidateLeadActivitiesCache(input: { leadId: string }) {
  revalidateDefinedTags([
    cacheTags.lead(input.leadId),
    cacheTags.leadActivities(input.leadId),
    cacheTags.leadDetails(input.leadId),
  ]);
}

export function invalidateTeamTasksCache(input: { teamId: string }) {
  revalidateDefinedTags([cacheTags.teamTasks(input.teamId)]);
}

export function invalidateTeamFilterPresetsCache(input: {
  teamId: string;
  profileId: string;
  scope: string;
}) {
  revalidateDefinedTags([cacheTags.teamFilterPresets(input.teamId, input.profileId, input.scope)]);
}

export function invalidateNotificationsCache(input: { recipientProfileIds: string[] }) {
  revalidateDefinedTags(
    input.recipientProfileIds.map((profileId) => cacheTags.notifications(profileId))
  );
}

export function invalidateRadarSegmentsCache(input: { teamId: string }) {
  revalidateDefinedTags([cacheTags.radarSegments(input.teamId)]);
}
