import { describe, expect, it } from "vitest";
import { microsoftAppScript, microsoftEndpoints } from "./microsoft";
import { slackAppUrl } from "./slack";

const CALLBACK = "https://gateway.example.com/team/callback";

describe("Slack link", () => {
  it("carries the callback, the scopes and MCP access", () => {
    const url = new URL(slackAppUrl(CALLBACK, ["chat:write", "users:read"]));
    expect(`${url.origin}${url.pathname}`).toBe("https://api.slack.com/apps");
    expect(url.searchParams.get("new_app")).toBe("1");
    expect(JSON.parse(String(url.searchParams.get("manifest_json")))).toEqual({
      display_information: { name: "LiteLLM MCP" },
      oauth_config: { redirect_urls: [CALLBACK], scopes: { user: ["chat:write", "users:read"] } },
      settings: { is_mcp_enabled: true, token_rotation_enabled: false },
    });
  });
});

describe("Microsoft script", () => {
  const grants = (script: string) => script.split("\n").filter((line) => line.startsWith("grant "));

  it("grants only what the chosen servers use", () => {
    expect(grants(microsoftAppScript(CALLBACK, ["microsoft_work_iq", "microsoft_admin"]))).toEqual([
      "grant fdcc1f02-fc51-4226-8753-f668596af7f7 WorkIQAgent.Ask",
      "grant 00000003-0000-0000-c000-000000000000 MCP.Server.Access",
      "grant 00000003-0000-0000-c000-000000000000 User.Read",
    ]);
  });

  it("makes its own app on every run, so a second gateway keeps the first one's app", () => {
    expect(microsoftAppScript(CALLBACK, [])).toContain('--display-name "LiteLLM MCP $(date +%s)"');
  });

  it("runs in a subshell, so a failed step does not close the admin's shell", () => {
    const lines = microsoftAppScript(CALLBACK, ["microsoft_admin"]).split("\n");
    expect([lines[0], lines.at(-1)]).toEqual(["(", ")"]);
  });

  it("signs users in through the tenant that owns the app", () => {
    expect(microsoftEndpoints(" contoso.onmicrosoft.com ")).toEqual({
      authorization_url: "https://login.microsoftonline.com/contoso.onmicrosoft.com/oauth2/v2.0/authorize",
      token_url: "https://login.microsoftonline.com/contoso.onmicrosoft.com/oauth2/v2.0/token",
    });
  });

  it("quotes the callback so a shell reads it as one value", () => {
    expect(microsoftAppScript("https://x.example/cb?a='$(id)'", [])).toContain(
      `--web-redirect-uris 'https://x.example/cb?a='\\''$(id)'\\''' --query`,
    );
  });
});
