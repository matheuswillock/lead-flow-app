import { LeadStatus, MeetingHeald, Prisma } from '@prisma/client';

// Status em que o lead só chega depois de a reunião acontecer. Fica de fora desqualificado e
// perdido: o lead pode ser descartado sem ter havido reunião.
export const POST_MEETING_STATUSES: LeadStatus[] = [
  LeadStatus.pricingRequest,
  LeadStatus.future_sale,
  LeadStatus.offerNegotiation,
  LeadStatus.pending_documents,
  LeadStatus.offerSubmission,
  LeadStatus.dps_agreement,
  LeadStatus.invoicePayment,
  LeadStatus.operator_denied,
  LeadStatus.contract_finalized,
];

// Mesma regra de buildMeetingHeldWhere, para linhas já carregadas em memória.
export function isMeetingHeld(lead: { meetingHeald: MeetingHeald | null; status: LeadStatus | null }): boolean {
  if (lead.meetingHeald === 'yes') return true;
  return lead.meetingHeald === null && lead.status !== null && POST_MEETING_STATUSES.includes(lead.status);
}

// Taxa de no-show (%) = no-shows / (realizadas + no-shows): só reuniões com desfecho conhecido.
// Agendadas ainda sem resultado (reunião futura ou sem marcação) não entram na base.
export function calcNoShowRate(noShowCount: number, meetingsHeld: number): number {
  const base = noShowCount + meetingsHeld;
  return base > 0 ? Math.round((noShowCount / base) * 10000) / 100 : 0;
}

// Reunião realizada =marcada como realizada ou lead que avançou no funil sem a marcação.
// meetingHeald "no" marcado explicitamente continua valendo.
export function buildMeetingHeldWhere(): Prisma.LeadWhereInput {
  return {
    OR: [{ meetingHeald: 'yes' }, { meetingHeald: null, status: { in: POST_MEETING_STATUSES } }],
  };
}
