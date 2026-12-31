import type { LeadCustomFieldDefinitionDTO } from "@/lib/leadCustomFields/types";

export interface HealthPlanOption {
  id: string;
  name: string;
}

export interface CloserOption {
  id: string;
  name: string;
  avatarImageUrl: string;
}

export interface SdrOption {
  id: string;
  name: string;
  avatarImageUrl: string;
}

export interface SubmitPublicLeadPayload {
  teamId: string;
  supabaseId?: string;
  name: string;
  email: string;
  phone: string;
  phoneCountry: string;
  cnpj?: string;
  age: string;
  currentHealthPlan: string;
  currentValue?: number;
  referenceHospital: string;
  currentTreatment: string;
  notes?: string;
  assignedTo: string;
  closerId?: string;
  meetingDate?: string;
  meetingTitle?: string;
  meetingNotes?: string;
  extraGuests?: string[];
  isTransfer?: boolean;
  saveAsDraft?: boolean;
  customFields?: Record<string, unknown>;
  source?: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  utmContent?: string;
  utmTerm?: string;
  landingUrl?: string;
  referrer?: string;
}

export interface SubmitPublicLeadResult {
  isValid: boolean;
  successMessages: string[];
  errorMessages: string[];
  lead?: {
    razaoSocial?: string | null;
  } | null;
}

export interface AvailabilityResult {
  availableTimes: string[];
  source: "google" | "internal";
}

export interface PublicLeadFormBootstrapData {
  teamName: string;
  healthPlans: HealthPlanOption[];
  closers: CloserOption[];
  sdrs: SdrOption[];
  // SPEC 40 DA3/T-40.5 (V8): `guestCandidates` (e-mail de membro do time)
  // removido do bootstrap público sem autenticação. Ver
  // `PublicLeadFormUseCase.ts`.
  timezone: string;
  hasTransferTargets: boolean;
  customFieldDefinitions: LeadCustomFieldDefinitionDTO[];
  /** O time ligou a aba Cotação (simulador) no formulário. */
  quoteEnabled: boolean;
  /** O envio pelo WhatsApp abre o WhatsApp Studio do usuário do link, em vez do wa.me. */
  whatsAppStudioEnabled: boolean;
}

export interface PreScheduleSlotsResult {
  occupiedSlots: number[];
  slotMinutes: number;
}

export interface IPublicLeadFormService {
  getBootstrapData(teamId: string, supabaseId?: string): Promise<PublicLeadFormBootstrapData>;
  getAvailability(teamId: string, closerId: string, date: string, supabaseId?: string): Promise<AvailabilityResult>;
  getPreScheduleSlots(teamId: string, date: string, supabaseId?: string): Promise<PreScheduleSlotsResult>;
  submitLead(payload: SubmitPublicLeadPayload): Promise<SubmitPublicLeadResult>;
}
