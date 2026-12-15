import type { TeamSummary } from "@/app/context/TeamContext";

export type McpScopeId =
  | "teams:read"
  | "leads:read"
  | "leads:write"
  | "tasks:read"
  | "tasks:write"
  | "meetings:read"
  | "meetings:write"
  | "attachments:read"
  | "attachments:write"
  | "simulator:read";

export type McpPermissionCategory = "write" | "read";

export type McpConsentPanelView = "overview" | "configure";

export interface McpScopeDefinition {
  id: McpScopeId;
  resource: "teams" | "leads" | "tasks" | "meetings" | "attachments" | "simulator";
  category: McpPermissionCategory;
  title: string;
  description: string;
  operationsCount: number;
  operationsSummary: string[];
}

export interface McpOAuthRequestContext {
  clientId: string;
  clientName: string;
  clientUri: string | null;
  clientHost: string | null;
  redirectUri: string | null;
  state: string | null;
  codeChallenge: string | null;
  codeChallengeMethod: string | null;
  resource: string | null;
  requestedScopes: McpScopeId[];
  isPreviewMode: boolean;
}

export interface McpUserAccount {
  supabaseId: string;
  profileId: string;
  fullName: string;
  email: string;
  avatarUrl: string | null;
  roleLabel: string;
}

export interface McpTeamOption {
  id: string;
  name: string;
  accountName: string;
  role: TeamSummary["role"];
  roleLabel: string;
  functions: TeamSummary["functions"];
  isDefault: boolean;
  isAccessible: boolean;
  isAssociateAccount: boolean;
}

export interface McpTeamAuthorizationState {
  selected: boolean;
  scopes: McpScopeId[];
}

export type McpTeamAuthorizationMap = Record<string, McpTeamAuthorizationState>;

export interface McpAuthorizedTeamPayload {
  teamId: string;
  teamName: string;
  scopes: McpScopeId[];
}

export interface McpConsentSubmissionResult {
  decision: "authorized" | "denied";
  mode: "awaiting_oauth_backend" | "redirected";
  allCurrentAndFutureTeams: boolean;
  authorizedTeams: McpAuthorizedTeamPayload[];
  redirectUrl: string | null;
  decidedAt: string;
}
