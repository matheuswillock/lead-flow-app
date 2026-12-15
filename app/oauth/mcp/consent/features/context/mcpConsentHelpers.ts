import type { TeamSummary } from "@/app/context/TeamContext";
import type {
  McpAuthorizedTeamPayload,
  McpOAuthRequestContext,
  McpScopeDefinition,
  McpScopeId,
  McpTeamAuthorizationMap,
  McpTeamOption,
} from "./McpConsentTypes";

export const MCP_SCOPE_DEFINITIONS: readonly McpScopeDefinition[] = [
  {
    id: "leads:write",
    resource: "leads",
    category: "write",
    title: "Leads (escrita)",
    description: "Criar novos leads, atualizar etapas do funil e excluir leads.",
    operationsCount: 3,
    operationsSummary: ["Criar lead", "Atualizar lead", "Excluir lead"],
  },
  {
    id: "tasks:write",
    resource: "tasks",
    category: "write",
    title: "Tarefas (escrita)",
    description: "Criar, atualizar e cancelar tarefas vinculadas aos leads.",
    operationsCount: 3,
    operationsSummary: ["Criar tarefa", "Atualizar tarefa", "Cancelar tarefa"],
  },
  {
    id: "meetings:write",
    resource: "meetings",
    category: "write",
    title: "Reuniões (escrita)",
    description: "Agendar, reagendar e cancelar reuniões no calendário do time.",
    operationsCount: 3,
    operationsSummary: ["Agendar reunião", "Atualizar reunião", "Cancelar reunião"],
  },
  {
    id: "attachments:write",
    resource: "attachments",
    category: "write",
    title: "Anexos (escrita)",
    description: "Enviar arquivos de propostas e remover anexos dos leads.",
    operationsCount: 2,
    operationsSummary: ["Enviar anexo", "Remover anexo"],
  },
  {
    id: "teams:read",
    resource: "teams",
    category: "read",
    title: "Times autorizados (leitura)",
    description: "Consultar identificador, nome, papel e funções nos times autorizados.",
    operationsCount: 1,
    operationsSummary: ["Listar time autorizado"],
  },
  {
    id: "leads:read",
    resource: "leads",
    category: "read",
    title: "Leads (leitura)",
    description: "Listar, pesquisar e visualizar detalhes completos de leads.",
    operationsCount: 3,
    operationsSummary: ["Listar leads", "Detalhar lead", "Buscar leads"],
  },
  {
    id: "tasks:read",
    resource: "tasks",
    category: "read",
    title: "Tarefas (leitura)",
    description: "Listar tarefas por período ou lead e consultar responsáveis.",
    operationsCount: 2,
    operationsSummary: ["Listar tarefas", "Detalhar tarefa"],
  },
  {
    id: "meetings:read",
    resource: "meetings",
    category: "read",
    title: "Reuniões (leitura)",
    description: "Consultar reuniões agendadas e detalhes da agenda do lead.",
    operationsCount: 2,
    operationsSummary: ["Listar reuniões", "Consultar reunião"],
  },
  {
    id: "attachments:read",
    resource: "attachments",
    category: "read",
    title: "Anexos (leitura)",
    description: "Listar documentos e anexos associados aos leads do time.",
    operationsCount: 1,
    operationsSummary: ["Listar anexos"],
  },
  {
    id: "simulator:read",
    resource: "simulator",
    category: "read",
    title: "Simulador de planos (leitura)",
    description: "Consultar operadoras, tabelas e simular cotações de planos.",
    operationsCount: 2,
    operationsSummary: ["Listar operadoras", "Simular cotação"],
  },
] as const;

export const ALL_MCP_SCOPES: McpScopeId[] = MCP_SCOPE_DEFINITIONS.map((item) => item.id);
export const READ_ONLY_MCP_SCOPES: McpScopeId[] = MCP_SCOPE_DEFINITIONS.filter(
  (item) => item.category === "read",
).map((item) => item.id);

const VALID_SCOPE_SET = new Set<string>(ALL_MCP_SCOPES);

function parseSafeHttpUrl(rawUrl: string | null): URL | null {
  if (!rawUrl) return null;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function parseMcpOAuthParams(
  searchParams: Pick<URLSearchParams, "get">,
): McpOAuthRequestContext {
  const rawClientId = searchParams.get("client_id")?.trim() || "";
  const rawClientName = searchParams.get("client_name")?.trim() || "";
  const rawClientUri = searchParams.get("client_uri")?.trim() || null;
  const rawRedirectUri = searchParams.get("redirect_uri")?.trim() || null;
  const rawState = searchParams.get("state")?.trim() || null;
  const rawCodeChallenge = searchParams.get("code_challenge")?.trim() || null;
  const rawCodeChallengeMethod = searchParams.get("code_challenge_method")?.trim() || null;
  const rawResource = searchParams.get("resource")?.trim() || null;
  const rawScope = searchParams.get("scope")?.trim() || "";

  const parsedScopes = rawScope
    ? rawScope
        .split(/[\s,]+/)
        .map((scope) => scope.trim())
        .filter((scope): scope is McpScopeId => VALID_SCOPE_SET.has(scope))
    : [];

  const requestedScopes = parsedScopes.length > 0 ? Array.from(new Set(parsedScopes)) : ALL_MCP_SCOPES;
  const clientHost =
    parseSafeHttpUrl(rawClientUri)?.host ?? parseSafeHttpUrl(rawRedirectUri)?.host ?? null;

  return {
    clientId: rawClientId || "mcp-client-preview",
    clientName: rawClientName || "Cliente MCP",
    clientUri: rawClientUri,
    clientHost,
    redirectUri: rawRedirectUri,
    state: rawState,
    codeChallenge: rawCodeChallenge,
    codeChallengeMethod: rawCodeChallengeMethod,
    resource: rawResource,
    requestedScopes,
    isPreviewMode: !rawClientId || !rawRedirectUri,
  };
}

export function buildOAuthApproveRedirectUrl(
  redirectUri: string | null,
  code: string,
  state: string | null,
): string | null {
  const safeRedirect = parseSafeHttpUrl(redirectUri);
  if (!safeRedirect || !code.trim()) return null;

  safeRedirect.searchParams.set("code", code.trim());
  if (state) {
    safeRedirect.searchParams.set("state", state);
  }
  return safeRedirect.toString();
}

export function normalizeServerMcpScopes(
  rawScopes: readonly string[] | undefined,
): McpScopeId[] | null {
  if (!Array.isArray(rawScopes) || rawScopes.length === 0) return null;
  const valid = rawScopes.filter((scope): scope is McpScopeId => VALID_SCOPE_SET.has(scope));
  return valid.length > 0 ? Array.from(new Set(valid)) : null;
}

export function buildGrantedScopeString(
  authorizedTeams: readonly McpAuthorizedTeamPayload[],
  fallbackScopes: readonly McpScopeId[],
): string {
  const unique = new Set<McpScopeId>();
  for (const team of authorizedTeams) {
    for (const scope of team.scopes) {
      unique.add(scope);
    }
  }
  const scopes = unique.size > 0 ? Array.from(unique) : fallbackScopes;
  return scopes.join(" ");
}

export function buildOAuthDenyRedirectUrl(oauth: McpOAuthRequestContext): string | null {
  const safeRedirect = parseSafeHttpUrl(oauth.redirectUri);
  if (!safeRedirect) return null;

  safeRedirect.searchParams.set("error", "access_denied");
  safeRedirect.searchParams.set(
    "error_description",
    "O usuário recusou a solicitação de acesso.",
  );
  if (oauth.state) {
    safeRedirect.searchParams.set("state", oauth.state);
  }
  return safeRedirect.toString();
}

export function getScopeDefinitionsByCategory(
  requestedScopes: readonly McpScopeId[],
  category: "write" | "read",
): { scopes: McpScopeDefinition[]; operationsCount: number } {
  const requestedSet = new Set(requestedScopes);
  const scopes = MCP_SCOPE_DEFINITIONS.filter(
    (definition) => definition.category === category && requestedSet.has(definition.id),
  );
  const operationsCount = scopes.reduce((sum, scope) => sum + scope.operationsCount, 0);
  return { scopes, operationsCount };
}

export function formatRoleLabel(
  role: TeamSummary["role"] | string | null | undefined,
  functions: readonly string[] = [],
): string {
  const baseRole =
    role === "manager"
      ? "Gestor"
      : role === "backoffice"
        ? "Backoffice"
        : "Operador";

  if (functions.length === 0) {
    return baseRole;
  }

  return `${baseRole} · ${functions.join(" · ")}`;
}

export function mapTeamSummaryToOption(team: TeamSummary): McpTeamOption {
  const isAccessible = team.isAccessible !== false && team.accountSubscriptionActive !== false;
  return {
    id: team.id,
    name: team.name,
    accountName: team.accountName ?? team.name,
    role: team.role,
    roleLabel: formatRoleLabel(team.role, team.functions),
    functions: team.functions,
    isDefault: team.isDefault,
    isAccessible,
    isAssociateAccount: Boolean(team.isAssociateAccount),
  };
}

export function createInitialTeamAuthorizations(
  teams: readonly McpTeamOption[],
  defaultScopes: readonly McpScopeId[],
): McpTeamAuthorizationMap {
  const accessibleTeams = teams.filter((team) => team.isAccessible);
  const preselectedTeam =
    accessibleTeams.find((team) => team.isDefault) ??
    (accessibleTeams.length === 1 ? accessibleTeams[0] : undefined);

  const initial: McpTeamAuthorizationMap = {};
  for (const team of teams) {
    const isPreselected = Boolean(preselectedTeam && team.id === preselectedTeam.id);
    initial[team.id] = {
      selected: isPreselected,
      scopes: [...defaultScopes],
    };
  }
  return initial;
}

export function setAllAccessibleTeamsSelection(
  current: McpTeamAuthorizationMap,
  teams: readonly McpTeamOption[],
  selected: boolean,
  defaultScopes: readonly McpScopeId[],
): McpTeamAuthorizationMap {
  const next: McpTeamAuthorizationMap = { ...current };
  for (const team of teams) {
    const existingScopes = current[team.id]?.scopes;
    next[team.id] = {
      selected: team.isAccessible ? selected : false,
      scopes: existingScopes && existingScopes.length > 0 ? existingScopes : [...defaultScopes],
    };
  }
  return next;
}

export function toggleTeamAuthorization(
  current: McpTeamAuthorizationMap,
  team: McpTeamOption,
  defaultScopes: readonly McpScopeId[],
): McpTeamAuthorizationMap {
  if (!team.isAccessible) {
    return current;
  }
  const existing = current[team.id];
  const nextSelected = !(existing?.selected ?? false);
  const nextScopes =
    existing?.scopes && existing.scopes.length > 0 ? existing.scopes : [...defaultScopes];

  return {
    ...current,
    [team.id]: {
      selected: nextSelected,
      scopes: nextScopes,
    },
  };
}

export function applyConfigureSelection(
  current: McpTeamAuthorizationMap,
  teams: readonly McpTeamOption[],
  options: {
    allCurrentAndFutureTeams: boolean;
    selectedTeamIds: readonly string[];
    scopes: readonly McpScopeId[];
  },
): McpTeamAuthorizationMap {
  const selectedSet = new Set(options.selectedTeamIds);
  const normalizedScopes = Array.from(new Set<McpScopeId>(["teams:read", ...options.scopes]));

  const next: McpTeamAuthorizationMap = { ...current };
  for (const team of teams) {
    const isSelected =
      team.isAccessible && (options.allCurrentAndFutureTeams || selectedSet.has(team.id));
    next[team.id] = {
      selected: isSelected,
      scopes: normalizedScopes,
    };
  }
  return next;
}

export function filterTeamsByQuery(
  teams: readonly McpTeamOption[],
  query: string,
): McpTeamOption[] {
  const normalizedQuery = normalizeText(query);
  if (!normalizedQuery) {
    return [...teams];
  }
  return teams.filter((team) => {
    const teamName = normalizeText(team.name);
    const accountName = normalizeText(team.accountName);
    return teamName.includes(normalizedQuery) || accountName.includes(normalizedQuery);
  });
}

function normalizeText(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "");
}

export function getAuthorizedTeamsPayload(
  authorizations: McpTeamAuthorizationMap,
  teams: readonly McpTeamOption[],
  allCurrentAndFutureTeams = false,
): McpAuthorizedTeamPayload[] {
  const payload: McpAuthorizedTeamPayload[] = [];
  for (const team of teams) {
    if (!team.isAccessible) continue;
    const auth = authorizations[team.id];
    if (!allCurrentAndFutureTeams && (!auth?.selected || auth.scopes.length === 0)) continue;
    payload.push({
      teamId: team.id,
      teamName: team.name,
      scopes: auth?.scopes?.length ? auth.scopes : ["teams:read"],
    });
  }
  return payload;
}

export function getInitials(label: string): string {
  const parts = label.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "CS";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

const TEAM_TONE_CLASSES = [
  "bg-primary/15 text-primary",
  "bg-semantic-info-surface text-semantic-info",
  "bg-semantic-success-surface text-semantic-success",
  "bg-semantic-new-surface text-semantic-new",
  "bg-semantic-warning-surface text-semantic-warning",
] as const;

export function getTeamToneClass(teamId: string): string {
  let hash = 0;
  for (let i = 0; i < teamId.length; i += 1) {
    hash = (hash * 31 + teamId.charCodeAt(i)) >>> 0;
  }
  return TEAM_TONE_CLASSES[hash % TEAM_TONE_CLASSES.length];
}
