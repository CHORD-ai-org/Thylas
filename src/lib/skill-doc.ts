/**
 * Pure domain helpers for Thylas Skill Detail pages (`/skills/:skillId`).
 *
 * Zero imports from `data/`, `state/`, or `pages/` so `lib/` stays pure and
 * unit tests run instantaneously.
 */

export type SkillDetailTab = 'overview' | 'try' | 'spec' | 'lineage';

export const SKILL_DETAIL_TABS: readonly SkillDetailTab[] = [
  'overview',
  'try',
  'spec',
  'lineage',
];

export type SkillSectionKind =
  | 'brief'
  | 'trigger'
  | 'steps'
  | 'rules'
  | 'failures'
  | 'blocked'
  | 'source'
  | 'verify'
  | 'license'
  | 'generic';

export type SkillDocSection = {
  id: string;
  heading: string;
  kind: SkillSectionKind;
  rawText: string;
  /** Extracted numbered step items when `kind === 'steps'`. */
  steps: string[];
  /** Extracted bullet items when `kind === 'rules' | 'failures'`. */
  bullets: string[];
};

export type SkillSummaryRef = {
  name: string;
  category: string;
  source?: string;
};

export type SkillMarkdownInput = {
  name: string;
  description: string;
  category: string;
  status: string;
  inputs?: string;
  outputs?: string;
  failsWhen?: string;
  verify?: string;
  source?: string;
};

const ACRONYMS = new Set([
  'ai', 'api', 'arr', 'asr', 'b2b', 'ceo', 'cfo', 'ciso', 'coo', 'cto', 'dcf',
  'ebitda', 'esg', 'etf', 'etl', 'eu', 'gdpr', 'gpu', 'hipaa', 'hr', 'hsr',
  'ip', 'ipo', 'iso', 'kpis', 'kpi', 'lbo', 'llm', 'lp', 'mna', 'nav', 'nlp',
  'ocr', 'okr', 'pdf', 'pe', 'qa', 'rag', 'sec', 'sla', 'sop', 'sql', 'ssh',
  'tdd', 'ui', 'us', 'ux', 'vc', 'wacc',
]);

function slugifyHeading(heading: string): string {
  return heading
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fa5]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'section';
}

function classifyHeading(heading: string): SkillSectionKind {
  const h = heading.trim().toLowerCase();
  if (h.startsWith('brief info') || h === 'summary' || h === 'overview') return 'brief';
  if (h.startsWith('trigger') || h === 'when to use') return 'trigger';
  if (h === 'steps' || h.startsWith('execution step') || h === 'procedure' || h === 'workflow') {
    return 'steps';
  }
  if (h.startsWith('hard rule') || h.startsWith('guardrail') || h === 'rules' || h === 'constraints') {
    return 'rules';
  }
  if (h.startsWith('failure') || h.startsWith('fails when') || h.startsWith('caveat')) {
    return 'failures';
  }
  if (h.startsWith('why blocked') || h === 'blocked') return 'blocked';
  if (h.startsWith('source note') || h === 'source' || h === 'provenance') return 'source';
  if (h === 'verify' || h === 'verification') return 'verify';
  if (h === 'license' || h === 'licensing') return 'license';
  return 'generic';
}

function extractNumberedItems(text: string): string[] {
  const items: string[] = [];
  for (const line of text.split(/\r?\n/)) {
    const match = /^\s*\d+\.\s+(.*)$/.exec(line);
    if (match?.[1]) {
      items.push(match[1].trim());
    } else if (items.length > 0 && line.trim() !== '' && !/^\s*[-*#]/.test(line)) {
      items[items.length - 1] = `${items[items.length - 1]} ${line.trim()}`;
    }
  }
  return items;
}

function extractBulletItems(text: string): string[] {
  const items: string[] = [];
  for (const line of text.split(/\r?\n/)) {
    const match = /^\s*[-*]\s+(.*)$/.exec(line);
    if (match?.[1]) {
      items.push(match[1].trim());
    }
  }
  return items;
}

/** Formats a skill slug or markdown `# H1` into a calm editorial title. */
export function humanizeSkillTitle(slugOrName: string, markdown?: string | null): string {
  if (markdown) {
    const h1 = /^\s*#\s+([^\r\n]+)/m.exec(markdown);
    if (h1?.[1]?.trim()) {
      const candidate = h1[1].trim();
      // Keep H1 if it's reasonably clean and fix well-known acronym casing
      return candidate
        .split(/\s+/)
        .map((word) => {
          const lower = word.toLowerCase();
          if (ACRONYMS.has(lower)) return lower.toUpperCase();
          return word;
        })
        .join(' ');
    }
  }

  const trimmed = slugOrName.trim();
  if (!trimmed) return 'Untitled Skill';
  if (!trimmed.includes('-') && !trimmed.includes('_')) return trimmed;

  return trimmed
    .split(/[-_]+/)
    .filter(Boolean)
    .map((part) => {
      const lower = part.toLowerCase();
      if (ACRONYMS.has(lower)) return lower.toUpperCase();
      if (part.length <= 2 && /^\d+$/.test(part)) return part;
      return `${part[0]!.toUpperCase()}${part.slice(1)}`;
    })
    .join(' ');
}

/** Parses `SKILL.md` markdown into structured semantic sections. */
export function parseSkillSections(markdown: string): SkillDocSection[] {
  const cleaned = markdown.replace(/\r\n/g, '\n').trim();
  if (!cleaned) return [];

  // Drop leading H1 line so sections start cleanly at `## ...`
  const withoutH1 = cleaned.replace(/^#\s+[^\n]+\n?/, '').trim();
  if (!withoutH1) return [];

  const chunks = withoutH1.split(/\n(?=## )/);
  const seenIds = new Map<string, number>();

  return chunks
    .map((chunk) => {
      const trimmed = chunk.trim();
      if (!trimmed.startsWith('## ')) return null;
      const newlineAt = trimmed.indexOf('\n');
      const heading = (newlineAt === -1 ? trimmed : trimmed.slice(0, newlineAt))
        .replace(/^##\s*/, '')
        .trim();
      const rawText = newlineAt === -1 ? '' : trimmed.slice(newlineAt + 1).trim();
      if (!heading) return null;

      const baseId = slugifyHeading(heading);
      const count = seenIds.get(baseId) ?? 0;
      seenIds.set(baseId, count + 1);
      const id = count === 0 ? baseId : `${baseId}-${count + 1}`;
      const kind = classifyHeading(heading);

      return {
        id,
        heading,
        kind,
        rawText,
        steps: kind === 'steps' ? extractNumberedItems(rawText) : [],
        bullets: kind === 'rules' || kind === 'failures' ? extractBulletItems(rawText) : [],
      } satisfies SkillDocSection;
    })
    .filter((item): item is SkillDocSection => item !== null);
}

/**
 * Removes sections whose content duplicates the Hero/Contract Strip/Blocked
 * banner so readers don't see identical lines twice.
 */
export function filterDisplaySections(
  sections: readonly SkillDocSection[],
  options: { hasBlockedBanner?: boolean; hasVerifyCommand?: boolean } = {},
): SkillDocSection[] {
  return sections.filter((sec) => {
    if (sec.kind === 'brief') return false;
    if (sec.kind === 'blocked' && options.hasBlockedBanner) return false;
    if (sec.kind === 'verify' && options.hasVerifyCommand) {
      // Drop verify section only when it contains nothing beyond a single fenced code block
      const withoutCode = sec.rawText.replace(/```[\s\S]*?```/g, '').trim();
      if (withoutCode === '') return false;
    }
    return true;
  });
}

export function extractBlockedReason(markdown: string): string {
  const sections = parseSkillSections(markdown);
  const blocked = sections.find((s) => s.kind === 'blocked');
  return blocked?.rawText.trim() ?? '';
}

export function extractSkillLicense(markdown: string): string | null {
  const sections = parseSkillSections(markdown);
  const lic = sections.find((s) => s.kind === 'license');
  if (!lic?.rawText) return null;
  if (/cc0/i.test(lic.rawText) && /mit/i.test(lic.rawText)) return 'CC0 1.0 / MIT';
  if (/apache[- ]?2/i.test(lic.rawText)) return 'Apache 2.0';
  if (/\bmit\b/i.test(lic.rawText)) return 'MIT';
  if (/bsd/i.test(lic.rawText)) return 'BSD';
  return lic.rawText.split(/[.\n]/)[0]?.trim().slice(0, 32) || null;
}

export function extractUpstreamShort(source?: string): string | null {
  if (!source) return null;
  const trimmed = source.trim();
  if (!trimmed) return null;
  const gh = /^https?:\/\/github\.com\/([^/]+\/[^/]+)/i.exec(trimmed);
  if (gh?.[1]) return gh[1];
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      return new URL(trimmed).hostname.replace(/^www\./, '');
    } catch {
      return trimmed.slice(0, 36);
    }
  }
  return trimmed.slice(0, 36);
}

/**
 * Picks up to `limit` genuinely related skills:
 * 1. Same category + same slug prefix (e.g. `capital-analyzing-*`)
 * 2. Same category + same upstream repo
 * 3. Same category
 */
export function pickRelatedSkills<T extends SkillSummaryRef>(
  current: SkillSummaryRef,
  all: readonly T[],
  limit = 3,
): T[] {
  const curPrefix = current.name.split('-').slice(0, 2).join('-');
  const curRepo = extractUpstreamShort(current.source);

  const scored: Array<{ item: T; score: number }> = [];
  for (const item of all) {
    if (item.name === current.name) continue;
    let score = 0;
    if (item.category === current.category) score += 10;
    if (curPrefix.length >= 4 && item.name.startsWith(`${curPrefix}-`)) score += 20;
    if (curRepo && extractUpstreamShort(item.source) === curRepo) score += 8;
    if (score > 0) scored.push({ item, score });
  }

  return scored
    .sort((a, b) => b.score - a.score || a.item.name.localeCompare(b.item.name))
    .slice(0, limit)
    .map((entry) => entry.item);
}

/** Synthesizes a clean YAML-frontmatter `SKILL.md` string for Spec view & download. */
export function buildSkillMarkdown(skill: SkillMarkdownInput, body = ''): string {
  const escape = (val: string) => val.replace(/\r?\n/g, ' ').replace(/"/g, '\\"').trim();
  const frontmatter = [
    '---',
    `name: ${skill.name}`,
    `description: "${escape(skill.description || '')}"`,
    `category: ${skill.category}`,
    `status: ${skill.status}`,
    skill.inputs ? `inputs: "${escape(skill.inputs)}"` : null,
    skill.outputs ? `outputs: "${escape(skill.outputs)}"` : null,
    skill.failsWhen ? `fails_when: "${escape(skill.failsWhen)}"` : null,
    skill.verify ? `verify: "${escape(skill.verify)}"` : null,
    skill.source ? `source: "${escape(skill.source)}"` : null,
    '---',
  ]
    .filter((line): line is string => line !== null)
    .join('\n');

  const trimmedBody = body.trim();
  if (!trimmedBody) {
    return `${frontmatter}\n\n# ${humanizeSkillTitle(skill.name)}\n\n${skill.description || ''}\n`;
  }
  return `${frontmatter}\n\n${trimmedBody}\n`;
}

export function extractTriggerPrompts(sections: readonly SkillDocSection[], fallbackInput = ''): string[] {
  const trigger = sections.find((s) => s.kind === 'trigger');
  const prompts: string[] = [];
  if (trigger?.rawText) {
    const quoted = Array.from(trigger.rawText.matchAll(/"([^"]{4,64})"/g)).map((m) => m[1]!.trim());
    for (const q of quoted.slice(0, 2)) {
      prompts.push(q);
    }
  }
  if (prompts.length === 0 && fallbackInput.trim()) {
    prompts.push(`Help me review: ${fallbackInput.trim()}`);
  }
  return prompts.slice(0, 3);
}
