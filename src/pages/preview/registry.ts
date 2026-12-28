export type PreviewEntry = {
  slug: string;
  title: string;
  subtitle: string;
  status: 'prototype' | 'review' | 'promoted';
  updated: string;
  tags: string[];
};

export const PREVIEW_ENTRIES: PreviewEntry[] = [
  {
    slug: 'coworkercot',
    title: 'Coworker CoT Timeline',
    subtitle:
      'Minimal borderless reasoning & execution trace tailored for Thylas Coworker System (GSC Chunks, Component Command Library, InterCoworker envelopes, and L2/L3 approval gates).',
    status: 'prototype',
    updated: '2026-12-28',
    tags: ['CoT', 'Coworker', 'Timeline', 'Dark-first'],
  },
  {
    slug: 'moveup',
    title: 'Move UP & Thread Stages',
    subtitle:
      'In-place work elevation across L1–L5: vertical L4 Thread Stages with CP-3 live patching, horizontal L5 Impact Map gating, Aggregate attachment, and quiet L1/L3 restraint.',
    status: 'prototype',
    updated: '2026-12-28',
    tags: ['Move UP', 'Stages', 'Impact Map', 'Aggregate'],
  },
];
