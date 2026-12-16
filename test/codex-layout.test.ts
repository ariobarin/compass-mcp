import assert from "node:assert/strict";
import test from "node:test";
import { buildServerInstructions } from "../src/server.js";
import { fixtureSource, revision, skillText } from "./fixture.js";

const profile = "# User preferences\n\n- current\n";

test("reads the Codex layout while sources.json does not exist", async () => {
  const catalog = await fixtureSource({
    "codex/AGENTS.md": profile,
    "manifests/portable-files.json": JSON.stringify({ agents: { skills: ["beta", "alpha"] } }),
    "codex/skills/alpha/SKILL.md": skillText("alpha", "Alpha workflow."),
    "codex/skills/beta/SKILL.md": skillText("beta", "Beta workflow.")
  }).loadCurrentCatalog();

  assert.equal(catalog.getProfile().text, profile);
  assert.equal(catalog.getProfile().url, `https://github.com/ariobarin/compass/blob/${revision}/codex/AGENTS.md`);
  assert.deepEqual(catalog.listSkills().map(skill => skill.name), ["alpha", "beta"]);
  assert.match((await catalog.getSkill("alpha")).url, /\/codex\/skills\/alpha\/SKILL\.md$/);
  assert.deepEqual(catalog.search("current").map(document => document.id), ["profile"]);
  assert.match(buildServerInstructions(catalog), /User profile\.[^\n]*\n# User preferences/);
});
