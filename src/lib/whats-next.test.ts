import { describe, expect, it } from 'vitest';
import {
  CADENCE_MS,
  formatUpdatedAgo,
  isScheduleDue,
  isWhatsNextCadence,
  synthesizeWhatsNext,
} from './whats-next';

describe('whats-next scheduler and synthesis engine', () => {
  it('validates cadence values and computes schedule due accurately', () => {
    expect(isWhatsNextCadence('4h')).toBe(true);
    expect(isWhatsNextCadence('weekly')).toBe(false);

    const now = 1_700_000_000_000;
    expect(isScheduleDue(now - CADENCE_MS['1h'] + 1000, '1h', now)).toBe(false);
    expect(isScheduleDue(now - CADENCE_MS['1h'], '1h', now)).toBe(true);
    expect(isScheduleDue(0, 'manual', now)).toBe(false);
    expect(formatUpdatedAgo(now - 10_000, now)).toBe('just now');
    expect(formatUpdatedAgo(now - 12 * 60_000, now)).toBe('12m ago');
  });

  it('ranks needs-input runs and high-attention inbox items ahead of general resumes', () => {
    const list = synthesizeWhatsNext({
      needsInputRuns: [
        {
          id: 'run-1',
          name: 'protocol-brief',
          workspace: 'Onda Lab',
          question: 'Confirm sample boundary?',
          when: '5h ago',
          route: '/w/ws-onda/processes/run-1',
        },
      ],
      failedRuns: [
        {
          id: 'run-2',
          name: 'ablation-7',
          workspace: 'Research',
          when: '3h ago',
          route: '/w/ws-research/processes/run-2',
        },
      ],
      liveRun: {
        id: 'run-live',
        name: 'lit-review',
        workspace: 'Research',
        activity: '14m',
        artifactCount: 3,
        route: '/w/ws-research/processes/run-live',
      },
      unreadInbox: [
        {
          id: 'ib-1',
          title: 'Approve parameter table update',
          preview: 'Protocol Reviewer proposed 2 edits',
          sender: 'Protocol Reviewer',
          needsAttention: true,
          route: '/inbox/ib-1',
        },
      ],
      recentObjects: [
        {
          id: 'f-1',
          label: 'raw-runs.parquet',
          kind: 'file',
          workspace: 'Research',
          when: '2h ago',
          route: '/w/ws-research/files/f-1',
        },
      ],
    });

    expect(list.map((i) => i.id)).toEqual([
      'next-run-run-1',
      'next-inbox-ib-1',
      'next-fail-run-2',
      'next-live-run-live',
      'next-rec-f-1',
    ]);

    const filtered = synthesizeWhatsNext(
      {
        needsInputRuns: [],
        failedRuns: [],
        liveRun: null,
        unreadInbox: [],
        recentObjects: [
          {
            id: 'f-1',
            label: 'raw-runs.parquet',
            kind: 'file',
            workspace: 'Research',
            when: '2h ago',
            route: '/w/ws-research/files/f-1',
          },
        ],
      },
      new Set(['next-rec-f-1']),
    );
    expect(filtered).toEqual([]);
  });
});
