import { describe, expect, it } from 'vitest';
import {
  buildSkillMarkdown,
  extractBlockedReason,
  extractSkillLicense,
  extractUpstreamShort,
  filterDisplaySections,
  humanizeSkillTitle,
  parseSkillSections,
  pickRelatedSkills,
} from './skill-doc';

const SAMPLE_FUNDEMETAL = `
# Fundemetal

## Brief info

Index of 24 cognitive protocols.

## Trigger

Use when a decision needs stress-testing.

## Steps

1. Pick the smallest protocol.
2. State the decision in one sentence.
3. Surface an objection and falsifiable claim.

## Hard rules

- Do not copy the whole upstream repo.
- Every output must include a trade-off.

## Verify

\`\`\`bash
python scripts/check_skills.py skills/01-metacognition/fundemetal
\`\`\`

## License

Repository: CC0 1.0. Individual skill folders: MIT.
`;

const SAMPLE_BLOCKED = `
# Grill Me

## Trigger

Use when the user says "grill me" or "challenge this decision".

## Why blocked

This skill depends on persistent session state.
`;

describe('skill-doc helpers', () => {
  it('humanizes kebab-case slugs with acronym preservation', () => {
    expect(humanizeSkillTitle('ai-act-readiness')).toBe('AI Act Readiness');
    expect(humanizeSkillTitle('superpowers-tdd')).toBe('Superpowers TDD');
    expect(humanizeSkillTitle('fundemetal', SAMPLE_FUNDEMETAL)).toBe('Fundemetal');
  });

  it('parses semantic sections, numbered steps, and rule bullets', () => {
    const sections = parseSkillSections(SAMPLE_FUNDEMETAL);
    expect(sections.map((s) => s.kind)).toEqual([
      'brief',
      'trigger',
      'steps',
      'rules',
      'verify',
      'license',
    ]);
    expect(sections[2]?.steps).toHaveLength(3);
    expect(sections[2]?.steps[0]).toBe('Pick the smallest protocol.');
    expect(sections[3]?.bullets).toHaveLength(2);
  });

  it('filters duplicate brief, blocked banner, and bare verify sections', () => {
    const sections = parseSkillSections(SAMPLE_FUNDEMETAL);
    const filtered = filterDisplaySections(sections, { hasVerifyCommand: true });
    expect(filtered.map((s) => s.kind)).toEqual(['trigger', 'steps', 'rules', 'license']);
  });

  it('extracts blocked reason, license, and upstream repo label', () => {
    expect(extractBlockedReason(SAMPLE_BLOCKED)).toContain('persistent session state');
    expect(extractSkillLicense(SAMPLE_FUNDEMETAL)).toBe('CC0 1.0 / MIT');
    expect(extractUpstreamShort('https://github.com/casemark/skills/tree/main/skills/capital/x')).toBe(
      'casemark/skills',
    );
    expect(extractUpstreamShort('from the start.md')).toBe('from the start.md');
  });

  it('ranks related skills by category + slug prefix + upstream source', () => {
    const current = {
      name: 'capital-analyzing-burn-multiple',
      category: '05-domain',
      source: 'https://github.com/casemark/skills/tree/main/a',
    };
    const pool = [
      current,
      { name: 'ai-act-readiness', category: '05-domain', source: 'https://github.com/alirezarezvani/claude-skills/x' },
      { name: 'capital-analyzing-alpha-decay', category: '05-domain', source: 'https://github.com/casemark/skills/tree/main/b' },
      { name: 'fundemetal', category: '01-metacognition', source: 'https://github.com/zbbsdsb/Fundemetal' },
    ];
    expect(pickRelatedSkills(current, pool, 2).map((x) => x.name)).toEqual([
      'capital-analyzing-alpha-decay',
      'ai-act-readiness',
    ]);
  });

  it('synthesizes frontmatter markdown for Spec view and downloads', () => {
    const md = buildSkillMarkdown(
      {
        name: 'demo-skill',
        description: 'Does a useful thing.',
        category: '02-engineering',
        status: 'referenced',
        inputs: 'prompt',
        outputs: 'checklist',
      },
      '## Steps\n\n1. Check inputs.',
    );
    expect(md).toContain('name: demo-skill');
    expect(md).toContain('inputs: "prompt"');
    expect(md).toContain('## Steps');
  });
});
