export interface LeadFormPageState {
  hasLeadFormAccess: boolean;
  isLoading: boolean;
  leadFormUrl: string;
  leadFormFullUrl: string;
}

export interface LeadFormPageActions {
  copyLeadFormUrl: () => Promise<void>;
}

/** Configuração da aba Cotação do formulário público, como a API devolve. */
export interface LeadFormQuoteSettings {
  quoteEnabled: boolean;
  /** O time tem o simulador de planos; sem ele o toggle não aparece. */
  simulatorAvailable: boolean;
  /** Master, manager e backoffice alteram; os demais só veem. */
  canEdit: boolean;
}

export interface LeadFormQuoteSettingsState {
  settings: LeadFormQuoteSettings | null;
  isLoading: boolean;
  isSaving: boolean;
  loadError: string | null;
}

export interface LeadFormQuoteSettingsActions {
  setQuoteEnabled: (enabled: boolean) => Promise<void>;
  retry: () => void;
}
