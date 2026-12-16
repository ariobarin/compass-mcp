// Compass before it became a plugin. Once the plugin layout is on Compass main, delete this file,
// its fallback in source.ts, test/codex-layout.test.ts, the Codex branch in test/compass-content.ts,
// and the Codex paragraph in README.md.
import { readSkills } from "./layout.js";
import type { CompassContent, ReadFile } from "./types.js";

const PROFILE_PATH = "codex/AGENTS.md";
const MANIFEST_PATH = "manifests/portable-files.json";

export async function loadCodexLayout(read: ReadFile): Promise<CompassContent> {
  const [profile, manifest] = await Promise.all([read(PROFILE_PATH), read(MANIFEST_PATH)]);
  if (profile === undefined || manifest === undefined) {
    throw new Error("Compass has neither sources.json nor the Codex profile and manifest");
  }
  const names = (JSON.parse(manifest) as { agents?: { skills?: unknown } }).agents?.skills;
  if (!Array.isArray(names) || names.some(name => typeof name !== "string")) {
    throw new Error("Compass manifest has no valid agents.skills list");
  }
  return {
    profile: { path: PROFILE_PATH, text: profile },
    skills: await readSkills(names as string[], name => `codex/skills/${name}/SKILL.md`, read)
  };
}
