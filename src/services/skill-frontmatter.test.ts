import { describe, expect, it } from 'vitest';
import { SKILL_STATUSES, catalogEntry, parseSkillMarkdown } from '../../scripts/lib/skill-frontmatter.mjs';

/**
 * The parser is the contract with the upstream chord-ai-skills repo (REPO-PLAN
 * P0-1): same rules as its build_release_index.py — `---` fences, `key: value`,
 * quotes stripped, name required.
 */
const SAMPLE = `---
name: superpowers-tdd
description: Use when implementing any feature or bugfix.
category: Engineering
status: referenced
inputs: a feature or bugfix
outputs: passing tests first
fails_when: tests are written after the code
verify: tests lead the implementation
source: https://github.com/obra/superpowers/tree/main/skills/test-driven-development
---

## Trigger
Implementing any feature.

## Steps
Write a failing test.

## Hard rules
Never write production code first.

## Verify
Tests lead.
`;

describe('parseSkillMarkdown', () => {
  it('splits frontmatter from body and strips quotes', () => {
    const { frontmatter, body } = parseSkillMarkdown(
      '---\nname: "quoted name"\nstatus: \'ready\'\n---\nBody here.',
    );
    expect(frontmatter.name).toBe('quoted name');
    expect(frontmatter.status).toBe('ready');
    expect(body).toBe('Body here.');
  });

  it('rejects a file without both fences', () => {
    expect(() => parseSkillMarkdown('name: x')).toThrow(/opening/);
    expect(() => parseSkillMarkdown('---\nname: x')).toThrow(/closing/);
  });

  it('skips lines without a colon inside the fence', () => {
    const { frontmatter } = parseSkillMarkdown('---\nname: x\nnoise\n---\n');
    expect(frontmatter).toEqual({ name: 'x' });
  });
});

describe('catalogEntry', () => {
  it('maps all nine fields and keeps the body', () => {
    const entry = catalogEntry(SAMPLE, 'skills/02-engineering/superpowers-tdd/SKILL.md');
    expect(entry).toMatchObject({
      name: 'superpowers-tdd',
      category: 'Engineering',
      status: 'referenced',
      failsWhen: 'tests are written after the code',
      source: 'https://github.com/obra/superpowers/tree/main/skills/test-driven-development',
      path: 'skills/02-engineering/superpowers-tdd/SKILL.md',
    });
    expect(entry.body).toContain('## Trigger');
  });

  it('requires a name and tolerates an unknown status as draft', () => {
    expect(() => catalogEntry('---\ndescription: no name\n---\n', 'p')).toThrow(/missing name/);
    const entry = catalogEntry('---\nname: x\nstatus: banana\n---\n', 'p');
    expect(entry.status).toBe('draft');
  });

  it('knows the five upstream statuses', () => {
    expect(SKILL_STATUSES).toEqual(['referenced', 'draft', 'ready', 'reused', 'blocked']);
  });
});
