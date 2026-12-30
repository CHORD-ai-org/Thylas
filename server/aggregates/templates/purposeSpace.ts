/**
 * `agg.purpose-space` — Purpose Space Aggregate Template (Line 1 · W4).
 * Works cleanly with NO Steward (manual MVP mode) and activates watcher wiring
 * as soon as an optional `purposeSteward` is attached.
 */
import type { AggregateTemplate } from '../../../src/lib/aggregate.ts';

export const PURPOSE_SPACE_AGGREGATE_TEMPLATE: AggregateTemplate = {
  kind: 'agg.purpose-space',
  version: '1.0.0',
  summary: 'Shared project Purpose overview with optional Steward watcher wiring.',
  allowedScopes: ['workspace', 'project'],
  memberSlots: [
    {
      slot: 'doc',
      summary: 'Versioned Purpose Space document component.',
      acceptedKinds: ['core.purpose-doc'],
      cardinality: 'one',
      criticality: 'required',
      ownership: 'owned',
    },
    {
      slot: 'watchedThreads',
      summary: 'Threads watched for significant convergence events.',
      acceptedKinds: ['core.thread', 'agg.work-thread'],
      cardinality: 'many',
      criticality: 'optional',
      ownership: 'referenced',
    },
  ],
  stewardSlots: [
    {
      slot: 'purposeSteward',
      roleSummary: 'Optional Coworker evaluating whether to propose Purpose updates.',
      optional: true,
    },
  ],
  wiringRules: [
    {
      id: 'watch-thread-snapshots',
      summary: 'Notify optional Purpose Steward when a watched thread captures a snapshot.',
      sourceSlot: 'watchedThreads',
      predicate: { eventTypes: ['thread.snapshot_captured'] },
      coalesceWindowMs: 5_000,
      action: {
        kind: 'notify_steward',
        stewardSlot: 'purposeSteward',
        intentSummary: 'Review new thread snapshot and propose a Purpose patch if focus shifted.',
      },
    },
  ],
  facadeCommands: [
    {
      definition: {
        id: 'purpose_space.read_overview',
        summary: 'Read the current Purpose overview via Bus.',
        mode: 'read',
        effect: { mutation: 'none', reversibility: 'reversible', idempotency: 'inherent', cost: 'free' },
        inputSchema: { type: 'object', properties: {}, additionalProperties: false },
      },
      steps: [
        {
          stepId: 'readDoc',
          targetSlot: 'doc',
          commandId: 'purpose.read',
          argTemplate: {},
        },
      ],
      rollbackOnFailure: false,
    },
  ],
  projection: {
    layoutKind: 'purpose-space',
    regions: [
      { region: 'main', slot: 'doc', renderAs: 'panel', hideWhenEmpty: false },
      { region: 'side', slot: 'watchedThreads', renderAs: 'chip', hideWhenEmpty: true },
    ],
  },
};
