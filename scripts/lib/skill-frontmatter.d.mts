export declare const SKILL_STATUSES: readonly string[];
export type SkillFrontmatter = Record<string, string>;
export type SkillCatalogEntry = {
  name: string;
  description: string;
  category: string;
  status: string;
  inputs: string;
  outputs: string;
  failsWhen: string;
  verify: string;
  source: string;
  path: string;
  body: string;
};
export declare function parseSkillMarkdown(text: string): { frontmatter: SkillFrontmatter; body: string };
export declare function catalogEntry(text: string, path: string): SkillCatalogEntry;
