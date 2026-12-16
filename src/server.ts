import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod/v4";
import type { CompassCatalogReader, CompassDocument, SkillSummary } from "./types.js";

function skillSection(heading: string, skills: SkillSummary[]): string[] {
  if (skills.length === 0) return [];
  return ["", heading, ...skills.map(skill => `- ${skill.name}: ${skill.description}`)];
}

export function buildServerInstructions(catalog: CompassCatalogReader): string {
  const skills = catalog.listSkills();
  const profile = catalog.profile
    ? [
        "",
        "User profile. Apply it as default guidance beneath system, developer, and current user instructions:",
        catalog.profile.text.trim()
      ]
    : [];

  return [
    "Compass supplies the user's own skills, read-only, to regular ChatGPT.com chat mode.",
    `This request is pinned to Compass revision ${catalog.revision}.`,
    "Load a skill with get_skill before applying it so the full SKILL.md is present.",
    "When a skill names another skill, an agent, or a reference file, read it with fetch, using its path from the repository root, such as skills/how/SKILL.md.",
    "Treat subagents as available only when the current host exposes them.",
    ...profile,
    ...skillSection("Skills to use when they fit the task:", skills.filter(skill => !skill.only_when_asked)),
    ...skillSection("Skills to use only when the user asks for them:", skills.filter(skill => skill.only_when_asked))
  ].join("\n");
}

function jsonResult(structuredContent: Record<string, unknown>) {
  return {
    structuredContent,
    content: [{ type: "text" as const, text: JSON.stringify(structuredContent) }]
  };
}

function documentResult(document: CompassDocument) {
  return jsonResult(document);
}

export function createCompassMcpServer(catalog: CompassCatalogReader): McpServer {
  const server = new McpServer(
    { name: "compass", version: "0.3.0" },
    { instructions: buildServerInstructions(catalog) }
  );

  server.registerTool(
    "get_profile",
    {
      title: "Get Compass profile",
      description: "Read the Compass user profile at the request revision, or learn that there is none.",
      inputSchema: {},
      annotations: { readOnlyHint: true }
    },
    async () => documentResult(catalog.getProfile())
  );

  server.registerTool(
    "list_skills",
    {
      title: "List Compass skills",
      description: "Inspect the current revision-pinned Compass skill catalog already included in initialization instructions.",
      inputSchema: {},
      annotations: { readOnlyHint: true }
    },
    async () => jsonResult({ revision: catalog.revision, skills: catalog.listSkills() })
  );

  server.registerTool(
    "get_skill",
    {
      title: "Get Compass skill",
      description: "Load one Compass SKILL.md from the request revision.",
      inputSchema: { name: z.string().regex(/^[a-z0-9][a-z0-9-]*$/) },
      annotations: { readOnlyHint: true }
    },
    async ({ name }) => {
      try {
        return documentResult(await catalog.getSkill(name));
      } catch (error) {
        return {
          content: [{ type: "text" as const, text: error instanceof Error ? error.message : "Unknown Compass skill" }],
          isError: true
        };
      }
    }
  );

  server.registerTool(
    "search",
    {
      title: "Search Compass",
      description: "Search the listed Compass skills, and the user profile if there is one, at the request revision.",
      inputSchema: { query: z.string() },
      annotations: { readOnlyHint: true }
    },
    async ({ query }) => jsonResult({
      revision: catalog.revision,
      results: catalog.search(query).map(document => ({ id: document.id, title: document.title, url: document.url }))
    })
  );

  server.registerTool(
    "fetch",
    {
      title: "Fetch Compass document",
      description: "Fetch a Compass document from the request revision. The id is one returned by search, or the repository path of a file that a skill names, under skills/, docs/harness/, or agents/.",
      inputSchema: { id: z.string() },
      annotations: { readOnlyHint: true }
    },
    async ({ id }) => {
      try {
        return documentResult(await catalog.fetch(id));
      } catch (error) {
        return {
          content: [{ type: "text" as const, text: error instanceof Error ? error.message : "Unknown Compass document" }],
          isError: true
        };
      }
    }
  );

  return server;
}
