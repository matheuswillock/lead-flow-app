import type {
  HealthPlanOption,
  CloserOption,
  SdrOption,
} from "../services/IPublicLeadFormService";
import type { LeadCustomFieldDefinitionDTO } from "@/lib/leadCustomFields/types";

export type BootstrapStatus = "loading" | "ready" | "error";

export interface PublicLeadFormState {
  teamId: string;
  teamName: string;
  legacySupabaseId?: string;
  bootstrapStatus: BootstrapStatus;
  bootstrapError: string | null;
  healthPlans: HealthPlanOption[];
  healthPlansLoading: boolean;
  closers: CloserOption[];
  closersLoading: boolean;
  sdrs: SdrOption[];
  timezone: string;
  hasTransferTargets: boolean;
  customFieldDefinitions: LeadCustomFieldDefinitionDTO[];
  /** Mostra as abas "Formulário de lead" e "Cotação". */
  quoteEnabled: boolean;
  /** O envio pelo WhatsApp abre o WhatsApp Studio, em vez do wa.me. */
  whatsAppStudioEnabled: boolean;
  availableTimes: string[];
  availabilityLoading: boolean;
  preScheduleOccupiedSlots: number[];
  preScheduleSlotMinutes: number;
  preScheduleSlotsLoading: boolean;
  isSubmitting: boolean;
  isSubmitted: boolean;
}

export interface PublicLeadFormActions {
  fetchAvailability: (closerId: string, date: string) => Promise<void>;
  fetchPreScheduleSlots: (date: string) => Promise<void>;
  submitLead: (data: {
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
  }) => Promise<{
    isValid: boolean;
    successMessages: string[];
    errorMessages: string[];
    lead?: { razaoSocial?: string | null } | null;
  }>;
  retryBootstrap: () => void;
  resetForm: () => void;
}
