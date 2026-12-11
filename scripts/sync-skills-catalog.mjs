#!/usr/bin/env node
/**
 * Sync the skills catalog from the upstream chord-ai-skills repo (REPO-PLAN
 * P0-1). Writes two vendored snapshots the app imports statically:
 *
 *   src/data/skills-catalog.json  — index (names, categories, statuses, links)
 *   src/data/skills-bodies.json   — SKILL.md bodies for the detail panel
 *
 * The parse rules are the upstream build script's (`skill-frontmatter.mjs`).
 * Duplicate names abort the sync — the upstream release build refuses them.
 *
 * Usage:
 *   node scripts/sync-skills-catalog.mjs            # fetch from GitHub
 *   node scripts/sync-skills-catalog.mjs --local X  # parse a local checkout
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { catalogEntry } from './lib/skill-frontmatter.mjs';

const REPO = 'CHORD-ai-org/chord-ai-skills';
const BRANCH = 'main';
const OUT_DIR = resolve('src/data');

const localIndex = process.argv.indexOf('--local');
const localRoot = localIndex === -1 ? null : resolve(process.argv[localIndex + 1] ?? '');

async function fetchText(url) {
  const res = await fetch(url, {
    headers: { 'user-agent': 'thylas-skills-sync', accept: 'application/vnd.github+json' },
  });
  if (!res.ok) throw new Error(`GET ${url} → ${res.status}`);
  return res.text();
}

function listLocalSkills(root) {
  const out = [];
  const skillsRoot = join(root, 'skills');
  for (const dir of readdirSync(skillsRoot).sort()) {
    const catDir = join(skillsRoot, dir);
    if (!statSync(catDir).isDirectory()) continue;
    for (const skill of readdirSync(catDir).sort()) {
      const file = join(catDir, skill, 'SKILL.md');
      try {
        if (statSync(file).isFile()) out.push({ path: `skills/${dir}/${skill}/SKILL.md`, local: file });
      } catch {
        /* not a skill dir */
      }
    }
  }
  return out;
}

async function listRemoteSkills() {
  const tree = JSON.parse(
    await fetchText(`https://api.github.com/repos/${REPO}/git/trees/${BRANCH}?recursive=1`),
  );
  const files = tree.tree
    .filter((t) => t.type === 'blob' && /^skills\/[^/]+\/[^/]+\/SKILL\.md$/.test(t.path))
    .map((t) => ({ path: t.path, local: null }));
  return { files, sha: tree.sha ?? '' };
}

async function categoryLabel(dir, local) {
  /* The README's first heading is "NN Label" — that label is the chip text. */
  try {
    const text = local
      ? readFileSync(join(local, 'skills', dir, 'README.md'), 'utf8')
      : await fetchText(`https://raw.githubusercontent.com/${REPO}/${BRANCH}/skills/${dir}/README.md`);
    const m = /^#\s*\d+\s+(.+)$/m.exec(text);
    if (m) return m[1].trim();
  } catch {
    /* fall through to the derived label */
  }
  return dir.replace(/^\d+-/, '').replace(/[-_]/g, ' ').replace(/^./, (c) => c.toUpperCase());
}

async function main() {
  const { files, sha } = localRoot
    ? { files: listLocalSkills(localRoot), sha: execFileSync('git', ['-C', localRoot, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim() }
    : await listRemoteSkills();
  if (files.length === 0) throw new Error('no skills found — refusing to write an empty catalog');

  const seen = new Map();
  const bodies = {};
  const queue = [...files];
  const workers = Array.from({ length: 8 }, async () => {
    for (;;) {
      const file = queue.shift();
      if (!file) return;
      const text = file.local
        ? readFileSync(file.local, 'utf8')
        : await fetchText(`https://raw.githubusercontent.com/${REPO}/${BRANCH}/${file.path}`);
      const entry = catalogEntry(text, file.path);
      if (seen.has(entry.name)) {
        throw new Error(`duplicate name "${entry.name}" (${seen.get(entry.name)?.path} and ${file.path})`);
      }
      const { body, ...index } = entry;
      bodies[entry.name] = body;
      seen.set(entry.name, index);
    }
  });
  await Promise.all(workers);

  const skills = [...seen.values()].sort((a, b) => a.name.localeCompare(b.name));
  const catDirs = [...new Set(skills.map((s) => s.path.split('/')[1]))].sort();
  const categories = [];
  for (const dir of catDirs) {
    categories.push({
      id: dir,
      label: await categoryLabel(dir, localRoot),
      count: skills.filter((s) => s.path.split('/')[1] === dir).length,
    });
  }

  mkdirSync(OUT_DIR, { recursive: true });
  const fetchedAt = new Date().toISOString();
  writeFileSync(
    join(OUT_DIR, 'skills-catalog.json'),
    JSON.stringify({ repo: REPO, commit: sha, fetchedAt, categories, skills }, null, 2) + '\n',
  );
  writeFileSync(join(OUT_DIR, 'skills-bodies.json'), JSON.stringify(bodies, null, 2) + '\n');
  console.log(`synced ${skills.length} skills across ${categories.length} categories (commit ${sha.slice(0, 7)})`);
}

main().catch((err) => {
  console.error(`FAIL ${err?.message ?? err}`);
  process.exit(1);
});
