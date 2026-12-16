import assert from "node:assert/strict";

type ToolResult = { isError?: boolean; structuredContent?: unknown };
type CallTool = (name: string, args: Record<string, unknown>) => Promise<ToolResult>;

/** Compares what the connector returns with the Compass files at the revision it reports. */
export async function checkCompassContent(revision: string, home: string, callTool: CallTool): Promise<string> {
  const raw = (path: string) => fetch(`https://raw.githubusercontent.com/ariobarin/compass/${revision}/${path}`);
  const call = async <T>(name: string, args: Record<string, unknown> = {}): Promise<T> => {
    const result = await callTool(name, args);
    assert.ok(!result.isError, `${name} ${JSON.stringify(args)} failed`);
    return result.structuredContent as T;
  };

  const profile = await call<{ text: string; url: string }>("get_profile");
  const listed = await call<{ revision: string; skills: Array<{ name: string }> }>("list_skills");
  assert.equal(listed.revision, revision);
  const names = listed.skills.map(skill => skill.name);
  for (const name of names) {
    assert.match(home, new RegExp(`>${name}<`));
    const skill = await call<{ text: string; url: string }>("get_skill", { name });
    assert.match(skill.text, new RegExp(`^name: ${name}$`, "m"));
    assert.ok(skill.url.includes(`/blob/${revision}/`));
  }

  const sourcesResponse = await raw("sources.json");
  if (sourcesResponse.status === 404) {
    assert.ok(profile.url.endsWith(`/blob/${revision}/codex/AGENTS.md`));
    const manifest = await (await raw("manifests/portable-files.json")).json() as { agents: { skills: string[] } };
    assert.deepEqual([...names].sort(), [...manifest.agents.skills].sort());
    return `${names.length} skills, Codex layout`;
  }

  assert.equal(sourcesResponse.status, 200);
  const sources = await sourcesResponse.json() as { skills: Record<string, object>; own: object };
  const expected = [...Object.values(sources.skills).flatMap(Object.keys), ...Object.keys(sources.own)];
  assert.deepEqual([...names].sort(), expected.sort());
  assert.match(profile.text, /no user profile/);

  for (const path of ["skills/how/SKILL.md", "docs/harness/claude-code.md", "agents/poteto-agent.md"]) {
    const file = await call<{ text: string }>("fetch", { id: path });
    assert.equal(file.text, await (await raw(path)).text());
  }
  for (const id of ["README.md", "skills/../README.md"]) {
    assert.equal((await callTool("fetch", { id })).isError, true);
  }
  return `${names.length} skills, plugin layout`;
}
