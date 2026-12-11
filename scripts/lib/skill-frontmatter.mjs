/**
 * SKILL.md frontmatter parser — the same rules as the upstream
 * `chord-ai-skills/scripts/build_release_index.py`: an opening `---` line, a
 * closing `---` line, `key: value` pairs with surrounding quotes stripped.
 * Pure ESM so both the sync script and the vitest suite can import it.
 */

export const SKILL_STATUSES = ['referenced', 'draft', 'ready', 'reused', 'blocked'];

/** @returns {{ frontmatter: Record<string, string>, body: string }} */
export function parseSkillMarkdown(text) {
  const lines = text.split(/\r?\n/);
  if (!lines.length || lines[0].trim() !== '---') {
    throw new Error('missing opening ---');
  }
  let end = -1;
  for (let i = 1; i < lines.length; i += 1) {
    if (lines[i].trim() === '---') {
      end = i;
      break;
    }
  }
  if (end === -1) throw new Error('missing closing ---');
  const frontmatter = {};
  for (const line of lines.slice(1, end)) {
    const at = line.indexOf(':');
    if (at === -1) continue;
    const key = line.slice(0, at).trim();
    let value = line.slice(at + 1).trim();
    value = value.replace(/^["']|["']$/g, '');
    frontmatter[key] = value;
  }
  return { frontmatter, body: lines.slice(end + 1).join('\n') };
}

/**
 * A catalog entry from one SKILL.md. `path` is the repo-relative file path and
 * becomes the source-of-truth link. The name is the identity — the upstream
 * build refuses duplicates, and so do we (the sync script enforces it).
 */
export function catalogEntry(text, path) {
  const { frontmatter, body } = parseSkillMarkdown(text);
  const name = (frontmatter.name ?? '').trim();
  if (name === '') throw new Error(`missing name: ${path}`);
  return {
    name,
    description: frontmatter.description ?? '',
    category: frontmatter.category ?? '',
    status: SKILL_STATUSES.includes(frontmatter.status) ? frontmatter.status : 'draft',
    inputs: frontmatter.inputs ?? '',
    outputs: frontmatter.outputs ?? '',
    failsWhen: frontmatter.fails_when ?? '',
    verify: frontmatter.verify ?? '',
    source: frontmatter.source ?? '',
    path,
    body,
  };
}
