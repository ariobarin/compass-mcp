import type { CompassCatalogReader, CompassContent, CompassDocument, ReadFile, SkillSummary } from "./types.js";

const REPOSITORY_URL = "https://github.com/ariobarin/compass";

function unquote(value: string): string {
  const trimmed = value.trim();
  if (trimmed.startsWith('"') && trimmed.endsWith('"')) {
    try {
      return JSON.parse(trimmed) as string;
    } catch {
      return trimmed.slice(1, -1);
    }
  }
  return trimmed;
}

function frontmatterValue(text: string, key: string): string | undefined {
  const frontmatter = text.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/)?.[1];
  if (!frontmatter) return undefined;
  const match = frontmatter.match(new RegExp(`^${key}:\\s*(.+)$`, "m"));
  return match ? unquote(match[1]) : undefined;
}

/** Files that skills may point to. Anything else in the repository stays out of reach. */
function isReadablePath(path: string): boolean {
  return /^(?:skills|docs\/harness|agents)\//.test(path)
    && path.split("/").every(segment => segment !== "" && segment !== "." && segment !== "..");
}

export class CompassCatalog implements CompassCatalogReader {
  readonly revision: string;
  readonly profile: CompassDocument | undefined;
  private readonly read: ReadFile;
  private readonly skills: SkillSummary[];
  private readonly documents = new Map<string, CompassDocument>();

  constructor(revision: string, content: CompassContent, read: ReadFile) {
    this.revision = revision;
    this.read = read;
    this.profile = content.profile && {
      id: "profile",
      title: "Compass user profile",
      text: content.profile.text,
      url: this.fileUrl(content.profile.path),
      metadata: { kind: "profile", source: content.profile.path, revision }
    };

    this.skills = content.skills
      .map(({ path, text }) => {
        const name = frontmatterValue(text, "name") ?? path.split("/").slice(-2)[0];
        const description = frontmatterValue(text, "description") ?? "";
        const url = this.fileUrl(path);
        this.documents.set(name, {
          id: `skill:${name}`,
          title: name,
          text,
          url,
          metadata: { kind: "skill", name, description, path, revision }
        });
        const only_when_asked = frontmatterValue(text, "disable-model-invocation") === "true";
        return { name, description, only_when_asked, url };
      })
      .sort((left, right) => left.name.localeCompare(right.name));
  }

  private fileUrl(path: string): string {
    return `${REPOSITORY_URL}/blob/${this.revision}/${path.split("/").map(encodeURIComponent).join("/")}`;
  }

  getProfile(): CompassDocument {
    return this.profile ?? {
      id: "profile",
      title: "Compass user profile",
      text: "Compass has no user profile at this revision. There are no preferences to apply.",
      url: `${REPOSITORY_URL}/tree/${this.revision}`,
      metadata: { kind: "profile", revision: this.revision }
    };
  }

  listSkills(): SkillSummary[] {
    return this.skills;
  }

  /** Also finds helper skills, which are not on the list but are named by skills that are. */
  async getSkill(name: string): Promise<CompassDocument> {
    const document = this.documents.get(name) ?? await this.readDocument(`skills/${name}/SKILL.md`);
    if (!document) throw new Error(`Unknown Compass skill: ${name}`);
    return document;
  }

  async fetch(id: string): Promise<CompassDocument> {
    if (id === "profile") return this.getProfile();
    if (id.startsWith("skill:")) return this.getSkill(id.slice("skill:".length));
    const document = await this.readDocument(id);
    if (!document) throw new Error(`Unknown Compass document: ${id}`);
    return document;
  }

  private async readDocument(path: string): Promise<CompassDocument | undefined> {
    if (!isReadablePath(path)) return undefined;
    const text = await this.read(path);
    if (text === undefined) return undefined;
    return {
      id: path,
      title: path,
      text,
      url: this.fileUrl(path),
      metadata: { kind: "file", path, revision: this.revision }
    };
  }

  search(query: string): CompassDocument[] {
    const normalized = query.trim().toLowerCase();
    const documents = [...(this.profile ? [this.profile] : []), ...this.documents.values()];
    if (!normalized) return documents;
    const terms = normalized.split(/\s+/).filter(Boolean);
    return documents
      .map(document => {
        const haystack = `${document.title}\n${document.metadata.description ?? ""}\n${document.text}`.toLowerCase();
        const score = terms.reduce((total, term) => total + (haystack.includes(term) ? 1 : 0), 0);
        return { document, score };
      })
      .filter(result => result.score > 0)
      .sort((left, right) => right.score - left.score || left.document.title.localeCompare(right.document.title))
      .map(result => result.document);
  }
}
