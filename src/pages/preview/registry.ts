export type PreviewEntry = {
  slug: string;
  title: string;
  subtitle: string;
  status: 'live' | 'planned';
  updated: string;
  visual: 'cot' | 'moveup' | 'component' | 'memory';
};

export const PREVIEW_ENTRIES: PreviewEntry[] = [
  {
    slug: 'coworkercot',
    title: 'Coworker CoT',
    subtitle: 'Minimal dark reasoning and execution trace with inline diffs and risk gates.',
    status: 'live',
    updated: '2026-12-28',
    visual: 'cot',
  },
  {
    slug: 'moveup',
    title: 'Move UP',
    subtitle: 'In-place elevation across L1–L5 with mode composer, curved tree stages, and cascading impact menu.',
    status: 'live',
    updated: '2026-12-29',
    visual: 'moveup',
  },
  {
    slug: 'component',
    title: 'Component Spec',
    subtitle: 'Progressive L0–L2 capability cards, honest health states, and objective EffectProfile.',
    status: 'planned',
    updated: 'Line 1',
    visual: 'component',
  },
  {
    slug: 'memory',
    title: 'Coworker Memory',
    subtitle: 'Reference-anchored revision drift, context folding, supersede lineage, and isolation firewall.',
    status: 'planned',
    updated: 'Line 2',
    visual: 'memory',
  },
];
