import type { CompassContent, CompassFile, ReadFile } from "./types.js";

type Sources = {
  skills?: Record<string, Record<string, unknown>>;
  own?: Record<string, unknown>;
};

export async function readSkills(names: string[], skillPath: (name: string) => string, read: ReadFile): Promise<CompassFile[]> {
  return Promise.all(names.map(async name => {
    if (!/^[a-z0-9][a-z0-9-]*$/.test(name)) {
      throw new Error(`Invalid Compass skill name: ${name}`);
    }
    const path = skillPath(name);
    const text = await read(path);
    if (text === undefined) throw new Error(`Compass lists ${name} but has no ${path}`);
    return { path, text };
  }));
}

/** `helpers` in sources.json are left out: skills read them, but they are not on the public list. */
export async function loadPluginLayout(sourcesText: string, read: ReadFile): Promise<CompassContent> {
  const sources = JSON.parse(sourcesText) as Sources;
  if (!sources.skills || !sources.own) {
    throw new Error("Compass sources.json has no skills or own list");
  }
  const names = [...Object.values(sources.skills).flatMap(Object.keys), ...Object.keys(sources.own)];
  return { skills: await readSkills(names, name => `skills/${name}/SKILL.md`, read) };
}
