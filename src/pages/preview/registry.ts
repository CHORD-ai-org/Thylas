export type PreviewEntry = {
  slug: string;
  title: string;
  subtitle: string;
  status: 'live' | 'planned';
  updated: string;
  visual: 'cot' | 'moveup' | 'inbox' | 'component' | 'memory';
};

export const PREVIEW_ENTRIES: PreviewEntry[] = [
  {
    slug: 'inbox',
    title: 'Inbox',
    subtitle: 'Split-pane queue for official, coworker, crew, people, and external alerts.',
    status: 'live',
    updated: '2026-12-29',
    visual: 'inbox',
  },
  {
    slug: 'coworkercot',
    title: 'Coworker CoT',
    subtitle: 'Minimal dark reasoning trace with inline diffs and risk gates.',
    status: 'live',
    updated: '2026-12-28',
    visual: 'cot',
  },
  {
    slug: 'moveup',
    title: 'Move UP',
    subtitle: 'L1–L5 mode composer, curved tree stages, and cascading impact menu.',
    status: 'live',
    updated: '2026-12-29',
    visual: 'moveup',
  },
  {
    slug: 'component',
    title: 'Component Spec',
    subtitle: 'Progressive L0–L2 cards, health states, and EffectProfile.',
    status: 'planned',
    updated: 'Line 1',
    visual: 'component',
  },
  {
    slug: 'memory',
    title: 'Coworker Memory',
    subtitle: 'Revision drift, context folding, supersede, and isolation walls.',
    status: 'planned',
    updated: 'Line 2',
    visual: 'memory',
  },
];
