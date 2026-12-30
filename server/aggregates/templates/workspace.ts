/**
 * `agg.workspace` — Top-level Workspace Aggregate Template (Line 1 · W4).
 * Maps to 12.28 Work Model `Workspace`.
 */
import type { AggregateTemplate } from '../../../src/lib/aggregate.ts';

export const WORKSPACE_AGGREGATE_TEMPLATE: AggregateTemplate = {
  kind: 'agg.workspace',
  version: '1.0.0',
  summary: 'Top-level workspace environment organizing files, notes, connectors, purpose spaces, and work threads.',
  allowedScopes: ['workspace'],
  memberSlots: [
    {
      slot: 'files',
      summary: 'Workspace shared file index component.',
      acceptedKinds: ['core.files'],
      cardinality: 'one',
      criticality: 'required',
      ownership: 'owned',
    },
    {
      slot: 'notes',
      summary: 'Workspace notes and provenance-backed artifacts.',
      acceptedKinds: ['core.note'],
      cardinality: 'many',
      criticality: 'optional',
      ownership: 'owned',
    },
    {
      slot: 'connectors',
      summary: 'Mounted external read-only connectors and MCP bridges (referenced, never copied).',
      acceptedKinds: ['connector.*', 'mcp.*'],
      cardinality: 'many',
      criticality: 'optional',
      ownership: 'referenced',
    },
    {
      slot: 'purposeSpaces',
      summary: 'Project or workspace Purpose Space aggregates.',
      acceptedKinds: ['agg.purpose-space'],
      cardinality: 'many',
      criticality: 'optional',
      ownership: 'owned',
    },
    {
      slot: 'workThreads',
      summary: 'Focused Work Thread aggregates hosted in this workspace.',
      acceptedKinds: ['agg.work-thread'],
      cardinality: 'many',
      criticality: 'optional',
      ownership: 'owned',
    },
  ],
  wiringRules: [],
  facadeCommands: [],
  projection: {
    layoutKind: 'workspace-shell',
    regions: [
      { region: 'main', slot: 'workThreads', renderAs: 'panel', hideWhenEmpty: false },
      { region: 'side', slot: 'files', renderAs: 'card', hideWhenEmpty: false },
      { region: 'side', slot: 'connectors', renderAs: 'chip', hideWhenEmpty: true },
    ],
  },
};
