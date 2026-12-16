import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { checkCompassContent } from "./compass-content.js";

const endpoint = new URL(process.env.COMPASS_MCP_URL ?? "https://compass.ariobarin.com/mcp");
const healthUrl = new URL("/healthz?fresh=1", endpoint);
const healthResponse = await fetch(healthUrl);
assert.equal(healthResponse.status, 200);
const health = await healthResponse.json() as { source_revision: string };
assert.match(health.source_revision, /^[a-f0-9]{40}$/);

const homeResponse = await fetch(new URL("/", endpoint));
assert.equal(homeResponse.status, 200);
assert.match(homeResponse.headers.get("content-type") ?? "", /^text\/html/);
const home = await homeResponse.text();
assert.match(home, new RegExp(`data-source-revision="${health.source_revision}"`));
assert.match(home, />handoff</);
assert.doesNotMatch(home, /action-items-to-prs/);
assert.match(home, /data-copy-target="mcp-endpoint"[^>]*>Copy<\/button>/);

const scriptResponse = await fetch(new URL("/site.js", endpoint));
assert.equal(scriptResponse.status, 200);
assert.match(scriptResponse.headers.get("content-type") ?? "", /^text\/javascript/);
assert.match(await scriptResponse.text(), /navigator\.clipboard\.writeText/);

const client = new Client({ name: "compass-remote-smoke", version: "0.3.0" });
const transport = new StreamableHTTPClientTransport(endpoint);

try {
  await client.connect(transport);
  const tools = await client.listTools();
  assert.deepEqual(
    tools.tools.map(tool => tool.name).sort(),
    ["fetch", "get_profile", "get_skill", "list_skills", "search"]
  );

  const summary = await checkCompassContent(health.source_revision, home, async (name, args) =>
    await client.callTool({ name, arguments: args }) as { isError?: boolean; structuredContent?: unknown });

  console.log(`compass remote smoke: ok (${summary}, ${health.source_revision})`);
} finally {
  await client.close();
}
