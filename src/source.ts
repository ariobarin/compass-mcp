import { CompassCatalog } from "./catalog.js";
import { loadCodexLayout } from "./codex-layout.js";
import { loadPluginLayout } from "./layout.js";
import type { ReadFile } from "./types.js";

const REPOSITORY = "ariobarin/compass";
const BRANCH = "main";
const HEAD_URL = `https://github.com/${REPOSITORY}.git/info/refs?service=git-upload-pack`;
const RAW_ROOT = `https://raw.githubusercontent.com/${REPOSITORY}`;
const DEFAULT_HEAD_CACHE_TTL_MS = 15_000;

type Fetcher = (input: string | URL | Request, init?: RequestInit) => Promise<Response>;

type RevisionCache = {
  revision: string;
  expiresAt: number;
};

function rawUrl(revision: string, path: string): string {
  const encodedPath = path.split("/").map(encodeURIComponent).join("/");
  return `${RAW_ROOT}/${revision}/${encodedPath}`;
}

export class GitHubCompassSource {
  private readonly fetcher: Fetcher;
  private readonly headCacheTtlMs: number;
  private headCache: RevisionCache | undefined;
  private readonly catalogCache = new Map<string, Promise<CompassCatalog>>();

  constructor(fetcher: Fetcher = (input, init) => globalThis.fetch(input, init), headCacheTtlMs = DEFAULT_HEAD_CACHE_TTL_MS) {
    this.fetcher = fetcher;
    this.headCacheTtlMs = headCacheTtlMs;
  }

  async resolveRevision(fresh = false): Promise<string> {
    const now = Date.now();
    if (!fresh && this.headCache && this.headCache.expiresAt > now) {
      return this.headCache.revision;
    }

    const response = await this.fetcher(HEAD_URL, {
      headers: { "user-agent": "compass-mcp" }
    });
    if (!response.ok) {
      throw new Error(`Resolve Compass main failed with HTTP ${response.status}`);
    }
    const body = await response.text();
    const match = body.match(/([a-f0-9]{40}) refs\/heads\/main(?:\0|\n|$)/i);
    if (!match) {
      throw new Error("GitHub returned no Compass main revision");
    }

    const revision = match[1];
    this.headCache = {
      revision,
      expiresAt: now + this.headCacheTtlMs
    };
    return revision;
  }

  async loadCurrentCatalog(freshRevision = false): Promise<CompassCatalog> {
    const revision = await this.resolveRevision(freshRevision);
    return this.loadCatalogAtRevision(revision);
  }

  loadCatalogAtRevision(revision: string): Promise<CompassCatalog> {
    const cached = this.catalogCache.get(revision);
    if (cached) return cached;

    const pending = this.fetchCatalog(revision);
    this.catalogCache.set(revision, pending);
    void pending.catch(() => this.catalogCache.delete(revision));
    return pending;
  }

  private async fetchCatalog(revision: string): Promise<CompassCatalog> {
    const read: ReadFile = path => this.readFile(revision, path);
    const sources = await read("sources.json");
    const content = sources === undefined ? await loadCodexLayout(read) : await loadPluginLayout(sources, read);
    return new CompassCatalog(revision, content, read);
  }

  private async readFile(revision: string, path: string): Promise<string | undefined> {
    const response = await this.fetcher(rawUrl(revision, path), {
      headers: { "user-agent": "compass-mcp" }
    });
    if (response.status === 404) return undefined;
    if (!response.ok) {
      throw new Error(`Fetch ${path} at ${revision} failed with HTTP ${response.status}`);
    }
    return response.text();
  }
}

export const compassRepository = `https://github.com/${REPOSITORY}`;
export const compassBranch = BRANCH;
