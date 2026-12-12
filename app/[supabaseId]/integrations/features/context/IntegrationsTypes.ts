import type { RadarPixelConfigData, RadarPixelHitLogItem, StudioWebhookLogItem } from "../services/IIntegrationsService";

export interface IntegrationsState {
  supabaseId: string;
  leadFormUrl: string;
  // SPEC 40 B-E2 (W25): destino real por trás do link curto `leadFormUrl`,
  // mostrado como texto de apoio na tela de Integrações.
  leadFormFullUrl: string;
  activeTeamId: string | null;
  studioWebhookConfig: {
    configured: boolean;
    tokenMode: "manual" | "auto" | "none";
    tokenPreview: string | null;
    expiryMode: "hours_24" | "months_6" | "indeterminate";
    expiresAt: string | null;
    isExpired: boolean;
    lastUsedAt: string | null;
    webhookUrl: string;
    webhookUrlTemplate: string;
  } | null;
  studioWebhookTokenMode: "manual" | "auto";
  studioWebhookManualToken: string;
  /**
   * SPEC 10, DA1/A-E1 (T-10.20) — controla o AlertDialog de confirmação de
   * rotação. Aberto quando o usuário clica "Rotacionar token" com
   * configuração existente; salvar só acontece na confirmação.
   */
  studioWebhookRotationDialogOpen: boolean;
  studioWebhookExpiryMode: "hours_24" | "months_6" | "indeterminate";
  studioWebhookGeneratedUrl: string;
  integrationsBootstrapLoading: boolean;
  studioWebhookLoading: boolean;
  studioWebhookSaving: boolean;
  studioWebhookLogs: StudioWebhookLogItem[];
  studioWebhookLogsLoading: boolean;
  selectedStudioWebhookLogId: string | null;
  studioWebhookContractJson: string;
  radarPixelConfig: RadarPixelConfigData | null;
  radarPixelAllowedOriginsInput: string;
  radarPixelLoading: boolean;
  radarPixelSaving: boolean;
  radarPixelDeleting: boolean;
  radarPixelHitLogs: RadarPixelHitLogItem[];
  radarPixelHitLogsLoading: boolean;
  selectedRadarPixelHitLogId: string | null;
}

export interface IntegrationsActions {
  copyLeadFormUrl: () => Promise<void>;
  loadStudioWebhookConfig: () => Promise<void>;
  loadStudioWebhookLogs: (options?: { force?: boolean }) => Promise<void>;
  setStudioWebhookTokenMode: (mode: "manual" | "auto") => void;
  setStudioWebhookManualToken: (token: string) => void;
  setStudioWebhookExpiryMode: (mode: "hours_24" | "months_6" | "indeterminate") => void;
  setSelectedStudioWebhookLogId: (logId: string | null) => void;
  /** SPEC 10, B-E1: decide sozinho se salva direto ou abre a confirmação de rotação. */
  requestSaveStudioWebhookConfig: () => void;
  confirmStudioWebhookRotation: () => void;
  cancelStudioWebhookRotation: () => void;
  copyStudioWebhookUrl: () => Promise<void>;
  copyStudioWebhookContract: () => Promise<void>;
  loadRadarPixelConfig: () => Promise<void>;
  loadRadarPixelHitLogs: (options?: { force?: boolean }) => Promise<void>;
  setRadarPixelAllowedOriginsInput: (value: string) => void;
  setSelectedRadarPixelHitLogId: (logId: string | null) => void;
  saveRadarPixelConfig: () => void;
  deleteRadarPixelConfig: () => void;
  copyRadarPixelSnippet: () => Promise<void>;
}
