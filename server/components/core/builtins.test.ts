import { describe, expect, it } from 'vitest';
import type { LiveIntegrationStatus } from '../../../src/lib/integrations.ts';
import type { FetchLike } from '../../integrations/googleCalendar.ts';
import { makeTestCtx, runComponentConformanceSuite } from '../conformance.ts';
import { ComponentRegistry } from '../registry.ts';
import { createGoogleCalendarDefinition } from '../connectors/googleCalendar.ts';
import { createFilesDefinition } from './files.ts';
import { createNoteDefinition } from './note.ts';
import { createPurposeDocDefinition } from './purposeDoc.ts';
import { createThreadDefinition } from './thread.ts';

/* 1. core.purpose-doc */
runComponentConformanceSuite('core.purpose-doc', async () => {
  let degraded = false;
  const registry = new ComponentRegistry();
  registry.register(
    createPurposeDocDefinition({
      checkHealth: () => (degraded ? { state: 'degraded', reasonCode: 'storage_offline' } : { state: 'active' }),
    }),
  );
  const instance = await registry.instantiate({
    id: 'cmp-purpose-1',
    kind: 'core.purpose-doc',
    scope: { kind: 'project', workspaceId: 'ws-1', projectId: 'proj-1' },
    config: {
      workspaceId: 'ws-1',
      projectId: 'proj-1',
      initialPurpose: 'Build Thylas Line 1 kernel',
      initialCurrentFocus: 'Complete W2 built-in components',
      initialOpenWork: [
        { id: 'w1', text: 'Finish purpose-doc', status: 'open' },
        { id: 'w2', text: 'Finish google-calendar', status: 'open' },
      ],
      initialNextFocus: 'Start W3 Bus Ring 0',
    },
  });
  return {
    instance,
    readCall: { commandId: 'purpose.read', args: {} },
    simulateDegraded: async () => {
      degraded = true;
      return {
        expectedState: 'degraded',
        expectedReasonCode: 'storage_offline',
        restore: async () => {
          degraded = false;
        },
      };
    },
    tightSnapshotOptions: { budget: { maxItems: 1 } },
    mutation: {
      makeWriteCall: (step) => ({
        commandId: 'purpose.apply_patch',
        args: { patch: { currentFocus: `Focus step ${step}` } },
      }),
      conflictingCall: {
        commandId: 'purpose.apply_patch',
        args: { patch: { currentFocus: 'Different focus' } },
      },
    },
  };
});

/* 2. connector.google-calendar (strictly read-only + secret canary audit) */
runComponentConformanceSuite('connector.google-calendar', async () => {
  const tokenCanary = 'ya29.a0SECRET_CANARY_NEVER_LEAK_TOKEN_XYZ';
  let status: LiveIntegrationStatus = 'connected';
  const mockFetch: FetchLike = async (input) => {
    const url = String(input);
    if (url.includes('/calendarList')) {
      return new Response(
        JSON.stringify({
          items: [
            { id: 'primary', summary: 'Work', primary: true, accessRole: 'owner' },
            { id: 'team@example.com', summary: 'Team', primary: false, accessRole: 'reader' },
          ],
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    }
    return new Response(
      JSON.stringify({
        items: [
          {
            id: 'evt-1',
            summary: 'Architecture Review',
            start: { dateTime: '2026-12-30T10:00:00Z' },
            end: { dateTime: '2026-12-30T11:00:00Z' },
          },
        ],
      }),
      { status: 200, headers: { 'content-type': 'application/json' } },
    );
  };

  const registry = new ComponentRegistry();
  registry.register(
    createGoogleCalendarDefinition({
      getConnectionState: async () => ({ configured: true, status }),
      getAccessToken: async () => tokenCanary,
      markStatus: async (next) => {
        status = next;
      },
      fetcher: mockFetch,
    }),
  );
  const instance = await registry.instantiate({
    id: 'cmp-gcal-1',
    kind: 'connector.google-calendar',
    scope: { kind: 'workspace', workspaceId: 'ws-1' },
    config: { integrationId: 'live-gcal-1' },
  });

  return {
    instance,
    secretCanaries: [tokenCanary],
    readCall: { commandId: 'gcal.list_calendars', args: {} },
    simulateDegraded: async () => {
      status = 'revoked';
      return {
        expectedState: 'degraded',
        expectedReasonCode: 'oauth_revoked',
        restore: async () => {
          status = 'connected';
        },
      };
    },
    tightSnapshotOptions: { budget: { maxItems: 1 } },
  };
});

/* 3. core.thread */
runComponentConformanceSuite('core.thread', async () => {
  let degraded = false;
  const registry = new ComponentRegistry();
  registry.register(
    createThreadDefinition({
      checkHealth: () => (degraded ? { state: 'degraded', reasonCode: 'thread_locked' } : { state: 'active' }),
    }),
  );
  const instance = await registry.instantiate({
    id: 'cmp-thread-1',
    kind: 'core.thread',
    scope: { kind: 'project', workspaceId: 'ws-1', projectId: 'proj-1' },
    config: {
      workspaceId: 'ws-1',
      title: 'Line 1 Design Thread',
      initialMessages: [
        { id: 'm1', role: 'user', content: 'Let us design Line 1', createdAt: '2026-12-30T00:00:00Z' },
        { id: 'm2', role: 'assistant', content: 'Starting with Component spec', createdAt: '2026-12-30T00:01:00Z' },
      ],
    },
  });
  return {
    instance,
    readCall: { commandId: 'thread.read_messages', args: {} },
    simulateDegraded: async () => {
      degraded = true;
      return {
        expectedState: 'degraded',
        expectedReasonCode: 'thread_locked',
        restore: async () => {
          degraded = false;
        },
      };
    },
    tightSnapshotOptions: { budget: { maxItems: 1 } },
    mutation: {
      makeWriteCall: (step) => ({
        commandId: 'thread.bind_context',
        args: { componentId: `cmp-ctx-${step}`, label: `Context ${step}` },
      }),
      conflictingCall: {
        commandId: 'thread.bind_context',
        args: { componentId: 'cmp-ctx-conflict', label: 'Conflict' },
      },
    },
  };
});

/* 4. core.files */
runComponentConformanceSuite('core.files', async () => {
  let degraded = false;
  const registry = new ComponentRegistry();
  registry.register(
    createFilesDefinition({
      checkHealth: () => (degraded ? { state: 'degraded', reasonCode: 'mount_offline' } : { state: 'active' }),
    }),
  );
  const instance = await registry.instantiate({
    id: 'cmp-files-1',
    kind: 'core.files',
    scope: { kind: 'workspace', workspaceId: 'ws-1' },
    config: {
      workspaceId: 'ws-1',
      initialFiles: [
        {
          id: 'f-1',
          folderId: null,
          name: 'readme.md',
          kind: 'md',
          sizeBytes: 32,
          updatedAt: '2026-12-30T00:00:00Z',
          textContent: 'Hello Thylas Line 1 architecture!',
        },
        {
          id: 'f-2',
          folderId: 'docs',
          name: 'notes.txt',
          kind: 'txt',
          sizeBytes: 12,
          updatedAt: '2026-12-30T00:00:00Z',
          textContent: 'Some notes..',
        },
      ],
    },
  });
  return {
    instance,
    readCall: { commandId: 'files.list', args: {} },
    simulateDegraded: async () => {
      degraded = true;
      return {
        expectedState: 'degraded',
        expectedReasonCode: 'mount_offline',
        restore: async () => {
          degraded = false;
        },
      };
    },
    tightSnapshotOptions: { budget: { maxItems: 1 } },
    mutation: {
      makeWriteCall: (step) => ({
        commandId: 'files.rename',
        args: { fileId: 'f-1', name: `readme-v${step}.md` },
      }),
      conflictingCall: {
        commandId: 'files.rename',
        args: { fileId: 'f-1', name: 'readme-conflict.md' },
      },
    },
  };
});

/* 5. core.note */
runComponentConformanceSuite('core.note', async () => {
  let degraded = false;
  const registry = new ComponentRegistry();
  registry.register(
    createNoteDefinition({
      checkHealth: () => (degraded ? { state: 'degraded', reasonCode: 'note_readonly' } : { state: 'active' }),
    }),
  );
  const instance = await registry.instantiate({
    id: 'cmp-note-1',
    kind: 'core.note',
    scope: { kind: 'project', workspaceId: 'ws-1', projectId: 'proj-1' },
    config: {
      workspaceId: 'ws-1',
      title: 'Research Summary',
      initialBody: 'Initial summary body with enough text to test truncation cleanly.',
      provenance: { threadId: 't-1', messageId: 'm-1', sourceRevision: 'v2' },
    },
  });
  return {
    instance,
    readCall: { commandId: 'note.read', args: {} },
    simulateDegraded: async () => {
      degraded = true;
      return {
        expectedState: 'degraded',
        expectedReasonCode: 'note_readonly',
        restore: async () => {
          degraded = false;
        },
      };
    },
    tightSnapshotOptions: { budget: { maxBytes: 100 } },
    mutation: {
      makeWriteCall: (step) => ({
        commandId: 'note.update_section',
        args: { body: `Updated body step ${step}` },
      }),
      conflictingCall: {
        commandId: 'note.update_section',
        args: { body: 'Conflicting body' },
      },
    },
  };
});

describe('W2 built-in domain behaviors', () => {
  it('google-calendar degrades honestly on HTTP 401 without leaking token', async () => {
    const canary = 'ya29.REVOKED_SECRET_TOKEN_12345';
    let currentStatus: LiveIntegrationStatus = 'connected';
    const transitions: string[] = [];
    const registry = new ComponentRegistry({
      onHealthTransition: (e) => transitions.push(`${e.report.state}:${e.report.reasonCode ?? ''}`),
    });
    registry.register(
      createGoogleCalendarDefinition({
        getConnectionState: async () => ({ configured: true, status: currentStatus }),
        getAccessToken: async () => canary,
        markStatus: async (next) => {
          currentStatus = next;
        },
        fetcher: async () => new Response(JSON.stringify({ error: 'invalid_grant' }), { status: 401 }),
      }),
    );

    const gcal = await registry.instantiate({
      id: 'cmp-gcal-401',
      kind: 'connector.google-calendar',
      scope: { kind: 'workspace', workspaceId: 'ws-1' },
      config: { integrationId: 'int-401' },
    });

    const res = await gcal.execute('gcal.list_events', {
      timeMin: '2026-12-30T00:00:00Z',
      timeMax: '2026-12-31T00:00:00Z',
    }, makeTestCtx());

    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error.kind).toBe('degraded');
      expect(res.error.reasonCode).toBe('oauth_revoked');
      expect(JSON.stringify(res)).not.toContain(canary);
    }
    expect((await gcal.health()).state).toBe('degraded');
    expect(transitions).toContain('degraded:oauth_revoked');
  });

  it('google-calendar reports unavailable when OAuth is not configured', async () => {
    const registry = new ComponentRegistry();
    registry.register(
      createGoogleCalendarDefinition({
        getConnectionState: async () => ({ configured: false }),
        getAccessToken: async () => {
          throw new Error('should not be called');
        },
      }),
    );
    const gcal = await registry.instantiate({
      id: 'cmp-gcal-unconf',
      kind: 'connector.google-calendar',
      scope: { kind: 'workspace', workspaceId: 'ws-1' },
      config: { integrationId: 'int-none' },
    });
    const health = await gcal.health();
    expect(health.state).toBe('unavailable');
    expect(health.reasonCode).toBe('not_configured');
  });

  it('core.files slices UTF-8 content by offset and maxBytes cleanly', async () => {
    const registry = new ComponentRegistry();
    registry.register(createFilesDefinition());
    const files = await registry.instantiate({
      id: 'cmp-files-slice',
      kind: 'core.files',
      scope: { kind: 'workspace', workspaceId: 'ws-1' },
      config: {
        workspaceId: 'ws-1',
        initialFiles: [
          {
            id: 'f-big',
            folderId: null,
            name: 'data.txt',
            kind: 'txt',
            sizeBytes: 26,
            updatedAt: '2026-12-30T00:00:00Z',
            textContent: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
          },
        ],
      },
    });
    const res = await files.execute<{ content: string; truncated: boolean; totalBytes: number }>(
      'files.read_slice',
      { fileId: 'f-big', offset: 2, maxBytes: 5 },
      makeTestCtx(),
    );
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.data.content).toBe('CDEFG');
      expect(res.data.truncated).toBe(true);
      expect(res.data.totalBytes).toBe(26);
    }
  });

  it('core.purpose-doc supports propose → apply → rollback full loop', async () => {
    const registry = new ComponentRegistry();
    registry.register(createPurposeDocDefinition());
    const purpose = await registry.instantiate({
      id: 'cmp-p-loop',
      kind: 'core.purpose-doc',
      scope: { kind: 'project', workspaceId: 'ws-1', projectId: 'p-1' },
      config: { workspaceId: 'ws-1', projectId: 'p-1', initialPurpose: 'Original' },
    });

    const prop = await purpose.execute<{ id: string }>(
      'purpose.propose_patch',
      { proposalId: 'p-1', patch: { purpose: 'Updated via proposal' } },
      makeTestCtx(),
    );
    expect(prop.ok).toBe(true);

    const applied = await purpose.execute<{ purpose: string }>(
      'purpose.apply_patch',
      { proposalId: 'p-1' },
      makeTestCtx(),
    );
    expect(applied.ok).toBe(true);
    if (applied.ok) {
      expect(applied.data.purpose).toBe('Updated via proposal');
      const rolled = await purpose.execute<{ purpose: string }>(
        applied.inverse!.commandId,
        applied.inverse!.args,
        makeTestCtx({ expectedRevision: applied.inverse!.expectedRevision }),
      );
      expect(rolled.ok).toBe(true);
      if (rolled.ok) expect(rolled.data.purpose).toBe('Original');
    }
  });
});
