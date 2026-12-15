import type {
  McpAuthorizedTeamPayload,
  McpConsentSubmissionResult,
  McpOAuthRequestContext,
  McpScopeId,
  McpTeamOption,
  McpUserAccount,
} from "../context/McpConsentTypes";

export interface McpConsentBootstrapData {
  account: McpUserAccount;
  teams: McpTeamOption[];
  resolvedClientName?: string | null;
  resolvedScopes?: McpScopeId[] | null;
}

export interface SubmitMcpConsentInput {
  oauth: McpOAuthRequestContext;
  allCurrentAndFutureTeams: boolean;
  authorizedTeams: McpAuthorizedTeamPayload[];
}

export interface DenyMcpConsentInput {
  oauth: McpOAuthRequestContext;
  supabaseId: string;
}

export interface IMcpConsentService {
  loadConsentBootstrap(
    supabaseId: string,
    fallbackEmail?: string | null,
    oauth?: McpOAuthRequestContext,
    initialBootstrap?: McpConsentBootstrapData | null,
  ): Promise<McpConsentBootstrapData>;
  switchAccount(returnPathWithSearch: string): Promise<void>;
  submitAuthorization(input: SubmitMcpConsentInput): Promise<McpConsentSubmissionResult>;
  denyAuthorization(input: DenyMcpConsentInput): Promise<McpConsentSubmissionResult>;
}
