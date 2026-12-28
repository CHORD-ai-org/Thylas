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
];
