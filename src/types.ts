export type CompassDocument = {
  id: string;
  title: string;
  text: string;
  url: string;
  metadata: Record<string, string>;
};

export type SkillSummary = {
  name: string;
  description: string;
  only_when_asked: boolean;
  url: string;
};

export type CompassFile = {
  path: string;
  text: string;
};

/** Reads a file at one fixed revision. Resolves to undefined when the file does not exist there. */
export type ReadFile = (path: string) => Promise<string | undefined>;

export type CompassContent = {
  profile?: CompassFile;
  skills: CompassFile[];
};

export interface CompassCatalogReader {
  readonly revision: string;
  readonly profile: CompassDocument | undefined;
  getProfile(): CompassDocument;
  listSkills(): SkillSummary[];
  getSkill(name: string): Promise<CompassDocument>;
  fetch(id: string): Promise<CompassDocument>;
  search(query: string): CompassDocument[];
}
