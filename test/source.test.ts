import assert from "node:assert/strict";
import test from "node:test";
import { buildServerInstructions } from "../src/server.js";
import { fixtureSource, revision, skillText } from "./fixture.js";

const files = {
  "sources.json": JSON.stringify({
    skills: { one: { beta: "skills/beta" }, two: { alpha: "skills/alpha" } },
    helpers: { one: { helper: "skills/helper", "principle-*": "skills/principle-*" } },
    own: { mine: "written for Compass" }
  }),
  "skills/alpha/SKILL.md": skillText("alpha", "Alpha workflow."),
  "skills/beta/SKILL.md": skillText("beta", '"Beta: quoted."', "disable-model-invocation: true\n"),
  "skills/mine/SKILL.md": skillText("mine", "My workflow."),
  "skills/helper/SKILL.md": skillText("helper", "Helper workflow."),
  "skills/alpha/references/notes.md": "# Notes\n",
  "docs/harness/app.md": "# App\n",
  "agents/worker.md": "# Worker\n",
  "README.md": "# Outside the readable folders\n",
  "docs/private.md": "# Outside the readable folders\n"
};

test("lists the public skills of the plugin layout from one exact revision", async () => {
  const calls: string[] = [];
  const catalog = await fixtureSource(files, calls).loadCurrentCatalog(true);

  assert.equal(catalog.revision, revision);
  assert.deepEqual(
    catalog.listSkills().map(skill => [skill.name, skill.description, skill.only_when_asked]),
    [["alpha", "Alpha workflow.", false], ["beta", "Beta: quoted.", true], ["mine", "My workflow.", false]]
  );
  assert.equal((await catalog.getSkill("alpha")).url, `https://github.com/ariobarin/compass/blob/${revision}/skills/alpha/SKILL.md`);

  const rawCalls = calls.filter(url => url.includes("raw.githubusercontent.com"));
  assert.equal(rawCalls.length, 4);
  assert.ok(rawCalls.every(url => url.includes(`/${revision}/`)));
});

test("says there is no profile instead of failing", async () => {
  const catalog = await fixtureSource(files).loadCurrentCatalog();

  assert.match(catalog.getProfile().text, /no user profile/);
  assert.deepEqual(await catalog.fetch("profile"), catalog.getProfile());
  assert.deepEqual(catalog.search("profile"), []);
  assert.doesNotMatch(buildServerInstructions(catalog), /User profile/);
});

test("tells the client which skills wait to be asked for", async () => {
  const instructions = buildServerInstructions(await fixtureSource(files).loadCurrentCatalog());

  assert.match(instructions, /when they fit the task:\n- alpha: Alpha workflow\.\n- mine: My workflow\.\n/);
  assert.match(instructions, /only when the user asks for them:\n- beta: Beta: quoted\.$/);
});

test("reads helper skills and the files that skills name", async () => {
  const catalog = await fixtureSource(files).loadCurrentCatalog();

  for (const path of ["skills/helper/SKILL.md", "skills/alpha/references/notes.md", "docs/harness/app.md", "agents/worker.md"] as const) {
    const document = await catalog.fetch(path);
    assert.equal(document.text, files[path]);
    assert.equal(document.url, `https://github.com/ariobarin/compass/blob/${revision}/${path}`);
  }
  assert.equal((await catalog.getSkill("helper")).text, files["skills/helper/SKILL.md"]);
  assert.ok(!catalog.listSkills().some(skill => skill.name === "helper"));
});

test("refuses paths outside the readable folders without requesting them", async () => {
  const calls: string[] = [];
  const catalog = await fixtureSource(files, calls).loadCurrentCatalog();
  const before = calls.length;

  for (const path of [
    "README.md",
    "sources.json",
    "docs/private.md",
    "skillsets/a.md",
    "skills",
    "skills/",
    "/skills/alpha/SKILL.md",
    "skills/../README.md",
    "skills/alpha/../../README.md",
    "docs/harness/../private.md",
    "skills/./alpha/SKILL.md",
    "skills//alpha/SKILL.md",
    "skill:../../README.md#",
    "https://example.com/skills/a.md"
  ]) {
    await assert.rejects(catalog.fetch(path), /Unknown Compass/, path);
  }
  assert.equal(calls.length, before);
});

test("encoded and backslash traversal stays a literal file name", async () => {
  const calls: string[] = [];
  const catalog = await fixtureSource(files, calls).loadCurrentCatalog();

  for (const path of ["skills/%2e%2e/README.md", "skills/..%2fREADME.md", "skills/..\\README.md", "skills/a?b#c"]) {
    await assert.rejects(catalog.fetch(path), /Unknown Compass document/, path);
    const { pathname, search, hash } = new URL(calls.at(-1)!);
    assert.ok(pathname.startsWith(`/ariobarin/compass/${revision}/skills/`), pathname);
    assert.equal(search + hash, "");
  }
});

test("a failed read of sources.json is an error, not the old layout", async () => {
  await assert.rejects(fixtureSource({ ...files, "sources.json": 503 }).loadCurrentCatalog(), /HTTP 503/);
});

test("a listed skill with no file is an error", async () => {
  await assert.rejects(fixtureSource({ ...files, "skills/mine/SKILL.md": 404 }).loadCurrentCatalog(), /lists mine/);
});

test("fresh revision checks bypass the short head cache", async () => {
  const calls: string[] = [];
  const source = fixtureSource(files, calls);

  await source.resolveRevision();
  await source.resolveRevision();
  await source.resolveRevision(true);

  assert.equal(calls.length, 2);
});
