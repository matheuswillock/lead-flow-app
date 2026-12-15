import { describe, expect, it } from "bun:test";
import {
  ALL_MCP_SCOPES,
  applyConfigureSelection,
  buildGrantedScopeString,
  buildOAuthApproveRedirectUrl,
  buildOAuthDenyRedirectUrl,
  createInitialTeamAuthorizations,
  filterTeamsByQuery,
  getAuthorizedTeamsPayload,
  getScopeDefinitionsByCategory,
  parseMcpOAuthParams,
  setAllAccessibleTeamsSelection,
  toggleTeamAuthorization,
} from "./mcpConsentHelpers";
import type { McpTeamOption } from "./McpConsentTypes";

const SAMPLE_TEAMS: McpTeamOption[] = [
  {
    id: "team-1",
    name: "Equipe Comercial Sul",
    accountName: "Corretora Sul",
    role: "manager",
    roleLabel: "Gestor",
    functions: ["SDR", "CLOSER"],
    isDefault: true,
    isAccessible: true,
    isAssociateAccount: false,
  },
  {
    id: "team-2",
    name: "Núcleo Saúde PME",
    accountName: "Corretora Sul",
    role: "operator",
    roleLabel: "Operador · SDR",
    functions: ["SDR"],
    isDefault: false,
    isAccessible: true,
    isAssociateAccount: false,
  },
  {
    id: "team-3",
    name: "Unidade Suspensa",
    accountName: "Corretora Norte",
    role: "manager",
    roleLabel: "Gestor",
    functions: [],
    isDefault: false,
    isAccessible: false,
    isAssociateAccount: false,
  },
];

describe("mcpConsentHelpers", () => {
  it("parses OAuth query params and marks preview mode when client_id or redirect_uri is absent", () => {
    const preview = parseMcpOAuthParams(new URLSearchParams(""));
    expect(preview.isPreviewMode).toBe(true);
    expect(preview.clientName).toBe("Cliente MCP");
    expect(preview.requestedScopes).toEqual(ALL_MCP_SCOPES);

    const oauth = parseMcpOAuthParams(
      new URLSearchParams({
        client_id: "antigravity-mcp",
        client_name: "Google Antigravity",
        client_uri: "https://antigravity.google/app",
        redirect_uri: "http://127.0.0.1:4321/callback",
        state: "state-123",
        scope: "leads:read leads:write invalid:scope",
      }),
    );

    expect(oauth.isPreviewMode).toBe(false);
    expect(oauth.clientId).toBe("antigravity-mcp");
    expect(oauth.clientName).toBe("Google Antigravity");
    expect(oauth.clientHost).toBe("antigravity.google");
    expect(oauth.requestedScopes).toEqual(["leads:read", "leads:write"]);
  });

  it("ignores unsafe client_uri schemes when extracting clientHost", () => {
    const parsed = parseMcpOAuthParams(
      new URLSearchParams({
        client_id: "evil",
        client_uri: "javascript:void(0)",
        redirect_uri: "https://client.example.com/cb",
      }),
    );
    expect(parsed.clientHost).toBe("client.example.com");
  });

  it("builds safe OAuth deny redirect URL with error=access_denied and state", () => {
    const oauth = parseMcpOAuthParams(
      new URLSearchParams({
        client_id: "antigravity-mcp",
        redirect_uri: "http://127.0.0.1:4321/callback",
        state: "csrf-xyz",
      }),
    );

    const denyUrl = buildOAuthDenyRedirectUrl(oauth);
    expect(denyUrl).not.toBeNull();
    const parsed = new URL(denyUrl!);
    expect(parsed.origin).toBe("http://127.0.0.1:4321");
    expect(parsed.pathname).toBe("/callback");
    expect(parsed.searchParams.get("error")).toBe("access_denied");
    expect(parsed.searchParams.get("state")).toBe("csrf-xyz");

    const unsafeOAuth = parseMcpOAuthParams(
      new URLSearchParams({
        client_id: "evil",
        redirect_uri: "javascript:void(0)",
      }),
    );
    expect(buildOAuthDenyRedirectUrl(unsafeOAuth)).toBeNull();
  });

  it("counts write and read operations per category", () => {
    const write = getScopeDefinitionsByCategory(ALL_MCP_SCOPES, "write");
    const read = getScopeDefinitionsByCategory(ALL_MCP_SCOPES, "read");

    expect(write.scopes.length).toBe(4);
    expect(write.operationsCount).toBe(11);
    expect(read.scopes.length).toBe(6);
    expect(read.operationsCount).toBe(11);
  });

  it("preselects default accessible team and blocks toggling inaccessible teams", () => {
    const initial = createInitialTeamAuthorizations(SAMPLE_TEAMS, ALL_MCP_SCOPES);
    expect(initial["team-1"]?.selected).toBe(true);
    expect(initial["team-2"]?.selected).toBe(false);
    expect(initial["team-3"]?.selected).toBe(false);

    const afterMulti = toggleTeamAuthorization(initial, SAMPLE_TEAMS[1], ALL_MCP_SCOPES);
    expect(afterMulti["team-2"]?.selected).toBe(true);

    const afterBlocked = toggleTeamAuthorization(afterMulti, SAMPLE_TEAMS[2], ALL_MCP_SCOPES);
    expect(afterBlocked["team-3"]?.selected).toBe(false);

    const authorized = getAuthorizedTeamsPayload(afterBlocked, SAMPLE_TEAMS);
    expect(authorized.map((item) => item.teamId)).toEqual(["team-1", "team-2"]);
  });

  it("selects or clears all accessible teams at once without authorizing inactive teams", () => {
    const initial = createInitialTeamAuthorizations(SAMPLE_TEAMS, ALL_MCP_SCOPES);
    const allSelected = setAllAccessibleTeamsSelection(
      initial,
      SAMPLE_TEAMS,
      true,
      ALL_MCP_SCOPES,
    );
    expect(getAuthorizedTeamsPayload(allSelected, SAMPLE_TEAMS, true).map((t) => t.teamId)).toEqual([
      "team-1",
      "team-2",
    ]);

    const allCleared = setAllAccessibleTeamsSelection(
      allSelected,
      SAMPLE_TEAMS,
      false,
      ALL_MCP_SCOPES,
    );
    expect(getAuthorizedTeamsPayload(allCleared, SAMPLE_TEAMS, false)).toEqual([]);
  });

  it("applies inline Configure selections and preserves teams:read", () => {
    const initial = createInitialTeamAuthorizations(SAMPLE_TEAMS, ALL_MCP_SCOPES);
    const updated = applyConfigureSelection(initial, SAMPLE_TEAMS, {
      allCurrentAndFutureTeams: false,
      selectedTeamIds: ["team-2"],
      scopes: ["leads:read"],
    });

    expect(updated["team-1"]?.selected).toBe(false);
    expect(updated["team-2"]?.selected).toBe(true);
    expect(updated["team-2"]?.scopes).toEqual(["teams:read", "leads:read"]);
  });

  it("filters teams ignoring case and diacritics", () => {
    expect(filterTeamsByQuery(SAMPLE_TEAMS, "nucleo").map((team) => team.id)).toEqual([
      "team-2",
    ]);
    expect(filterTeamsByQuery(SAMPLE_TEAMS, "NORTE").map((team) => team.id)).toEqual([
      "team-3",
    ]);
  });

  it("builds safe OAuth approve redirect URL and merges granted scopes including simulator:read", () => {
    const approveUrl = buildOAuthApproveRedirectUrl(
      "http://127.0.0.1:4321/callback",
      "code-xyz",
      "st-1",
    );
    expect(approveUrl).toBe("http://127.0.0.1:4321/callback?code=code-xyz&state=st-1");
    expect(buildOAuthApproveRedirectUrl("javascript:void(0)", "code-xyz", "st-1")).toBeNull();

    const parsed = parseMcpOAuthParams(
      new URLSearchParams({
        client_id: "c-1",
        redirect_uri: "http://127.0.0.1:4321/callback",
        resource: "https://corretorstudio.com/api/mcp",
        scope: "leads:read simulator:read",
      }),
    );
    expect(parsed.resource).toBe("https://corretorstudio.com/api/mcp");
    expect(parsed.requestedScopes).toEqual(["leads:read", "simulator:read"]);

    const scopeStr = buildGrantedScopeString(
      [{ teamId: "team-1", teamName: "Alfa", scopes: ["leads:read", "simulator:read"] }],
      ALL_MCP_SCOPES,
    );
    expect(scopeStr).toBe("leads:read simulator:read");
  });
});
