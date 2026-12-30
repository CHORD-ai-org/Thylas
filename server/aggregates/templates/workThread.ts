/**
 * `agg.work-thread` — Core Evolvable Work Thread Aggregate Template (Line 1 · W4).
 *
 * Maps directly to the 12.28 `Thylas Work Model`:
 * - Starts lightweight at L1 (`dialogue: core.thread` only)
 * - Evolves IN-PLACE via `attachMember` / `detachMember` (Move UP / Move Down)
 *   to mount `contract`, `record`, `process`, `artifacts`, and `verification`
 *   without migrating context or losing existing dialogue history.
 */
import type { AggregateTemplate } from '../../../src/lib/aggregate.ts';

export const WORK_THREAD_AGGREGATE_TEMPLATE: AggregateTemplate = {
  kind: 'agg.work-thread',
  version: '1.0.0',
  summary: 'Core focused Work aggregate that starts as dialogue and evolves in-place through Move UP.',
  allowedScopes: ['workspace', 'project'],
  memberSlots: [
    {
      slot: 'dialogue',
      summary: 'Primary conversation & context-binding entry component (L1+).',
      acceptedKinds: ['core.thread'],
      cardinality: 'one',
      criticality: 'required',
      ownership: 'owned',
    },
    {
      slot: 'purposeRef',
      summary: 'Optional read-only reference to the project Purpose Space.',
      acceptedKinds: ['agg.purpose-space', 'core.purpose-doc'],
      cardinality: 'optional_one',
      criticality: 'optional',
      ownership: 'referenced',
    },
    {
      slot: 'boundContext',
      summary: 'Explicitly bound workspace objects and external connectors.',
      acceptedKinds: ['*'],
      cardinality: 'many',
      criticality: 'optional',
      ownership: 'referenced',
    },
    {
      slot: 'contract',
      summary: 'Work Contract slot (goals, constraints, deliverables, acceptance; L2+ Move UP).',
      acceptedKinds: ['core.work-contract', 'core.note'],
      cardinality: 'optional_one',
      criticality: 'optional',
      ownership: 'owned',
    },
    {
      slot: 'record',
      summary: 'Work Record slot (objective evidence, decisions, progress, observed state; L2+ Move UP).',
      acceptedKinds: ['core.work-record', 'core.note'],
      cardinality: 'optional_one',
      criticality: 'optional',
      ownership: 'owned',
    },
    {
      slot: 'process',
      summary: 'Process slot (work plan, DAG dependencies, stages & handoffs; L3/L4 Move UP).',
      acceptedKinds: ['core.process-plan', 'core.note'],
      cardinality: 'optional_one',
      criticality: 'optional',
      ownership: 'owned',
    },
    {
      slot: 'artifacts',
      summary: 'Output artifacts produced by this work (referenced, never auto-deleted).',
      acceptedKinds: ['core.note', 'core.files'],
      cardinality: 'many',
      criticality: 'optional',
      ownership: 'referenced',
    },
    {
      slot: 'verification',
      summary: 'Verification checklist & evidence anchors (L2+ Move UP).',
      acceptedKinds: ['core.verification', 'core.note'],
      cardinality: 'optional_one',
      criticality: 'optional',
      ownership: 'owned',
    },
  ],
  wiringRules: [
    {
      id: 'record-thread-snapshot',
      summary: 'Update Work Record whenever the dialogue captures an audit snapshot (active once `record` is mounted).',
      sourceSlot: 'dialogue',
      predicate: { eventTypes: ['thread.snapshot_captured'] },
      action: {
        kind: 'invoke_member',
        targetSlot: 'record',
        commandId: 'note.propose_edit',
        argTemplate: {
          body: 'Recorded thread snapshot event.',
          rationale: 'Observed from dialogue slot snapshot capture',
        },
      },
    },
  ],
  facadeCommands: [
    {
      definition: {
        id: 'work_thread.bind_and_snapshot',
        summary: 'Bind a context component and immediately capture an immutable thread snapshot.',
        mode: 'mutate',
        effect: { mutation: 'local', reversibility: 'irreversible', idempotency: 'keyed', cost: 'free' },
        inputSchema: {
          type: 'object',
          required: ['componentId', 'snapshotId', 'summary'],
          properties: {
            componentId: { type: 'string', minLength: 1 },
            snapshotId: { type: 'string', minLength: 1 },
            summary: { type: 'string', minLength: 1 },
          },
          additionalProperties: false,
        },
      },
      steps: [
        {
          stepId: 'bind',
          targetSlot: 'dialogue',
          commandId: 'thread.bind_context',
          argTemplate: { componentId: '$args.componentId' },
        },
        {
          stepId: 'snap',
          targetSlot: 'dialogue',
          commandId: 'thread.capture_snapshot',
          argTemplate: { snapshotId: '$args.snapshotId', summary: '$args.summary' },
        },
      ],
      rollbackOnFailure: true,
    },
  ],
  projection: {
    layoutKind: 'work-thread',
    regions: [
      { region: 'header', slot: 'boundContext', renderAs: 'chip', hideWhenEmpty: true },
      { region: 'main', slot: 'dialogue', renderAs: 'panel', hideWhenEmpty: false },
      { region: 'side', slot: 'contract', renderAs: 'card', hideWhenEmpty: true },
      { region: 'side', slot: 'purposeRef', renderAs: 'card', hideWhenEmpty: true },
      { region: 'main', slot: 'process', renderAs: 'panel', hideWhenEmpty: true },
      { region: 'drawer', slot: 'record', renderAs: 'inspector', hideWhenEmpty: true },
      { region: 'drawer', slot: 'verification', renderAs: 'inspector', hideWhenEmpty: true },
    ],
  },
};
