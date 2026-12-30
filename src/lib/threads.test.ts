import { describe, expect, it } from 'vitest';
import {
  applyDecisionChoice,
  availableWorkbenchTabs,
  effectiveLayoutMode,
  extractCodeBlocks,
  filterThreads,
  formatThreadAge,
  hasDeliverables,
  pendingGateLabel,
  threadSummaryLine,
  type ThreadRecord,
} from './threads';

const baseThread = (overrides: Partial<ThreadRecord> = {}): ThreadRecord => ({
  id: 't-1',
  wsId: 'ws-research',
  title: '设计出后端架构',
  status: 'needs_input',
  coworkerIds: ['cw-reviewer'],
  createdAt: 1000,
  updatedAt: 5000,
  messages: [],
  archNodes: [
    {
      id: 'redis',
      layer: 'data',
      name: 'Redis Streams',
      tech: 'Cache + Queue',
      note: '待确认队列选型',
      highlight: 'warn',
    },
  ],
  artifacts: [
    {
      id: 'a-sql',
      title: 'schema.sql',
      kind: 'sql',
      lang: 'sql',
      version: 1,
      content: 'CREATE TABLE threads (id UUID PRIMARY KEY);',
      updatedAt: 4000,
    },
  ],
  decisions: [
    {
      id: 'd-queue',
      topic: '队列选型',
      chosenLabel: '待拍板',
      status: 'pending',
      linkedTaskId: 'task-3',
      options: [
        {
          id: 'opt-redis',
          label: 'Redis Streams',
          summary: '运维轻量',
          patchNode: {
            nodeId: 'redis',
            name: 'Redis Streams',
            tech: 'Cache + Queue (已定)',
            note: '已选定 Redis Streams。',
          },
        },
        {
          id: 'opt-kafka',
          label: 'Kafka',
          summary: '高吞吐事件流',
          patchNode: {
            nodeId: 'redis',
            name: 'Kafka + Redis',
            tech: 'Event Log + Cache',
            note: '已选定 Kafka。',
          },
        },
      ],
    },
  ],
  tasks: [{ id: 'task-3', text: '敲定异步队列选型', done: false, owner: '等你拍板', isGate: true }],
  contextRefs: [{ id: 'c-1', kind: 'note', label: 'PRD v2.md', detail: '2h ago' }],
  ...overrides,
});

describe('threads pure domain helpers', () => {
  it('collapses to pure single-pane stream when there are no deliverables yet', () => {
    const empty = baseThread({ archNodes: [], artifacts: [], decisions: [], tasks: [] });
    expect(hasDeliverables(empty)).toBe(false);
    expect(effectiveLayoutMode(empty, 'auto')).toBe('stream');
    expect(effectiveLayoutMode(empty, 'split')).toBe('stream');

    const rich = baseThread();
    expect(hasDeliverables(rich)).toBe(true);
    expect(effectiveLayoutMode(rich, 'auto')).toBe('split');
    expect(effectiveLayoutMode(rich, 'canvas')).toBe('canvas');
  });

  it('applies a decision choice across decisions, architecture nodes, tasks, and thread status', () => {
    const resolved = applyDecisionChoice(baseThread(), 'd-queue', 'opt-kafka', 9999);
    expect(resolved.status).toBe('active');
    expect(resolved.updatedAt).toBe(9999);
    expect(resolved.decisions[0]?.status).toBe('decided');
    expect(resolved.decisions[0]?.chosenLabel).toBe('Kafka');
    expect(resolved.archNodes[0]?.name).toBe('Kafka + Redis');
    expect(resolved.archNodes[0]?.highlight).toBe('ok');
    expect(resolved.tasks[0]?.done).toBe(true);
    expect(resolved.tasks[0]?.isGate).toBe(false);
    expect(pendingGateLabel(resolved)).toBeNull();
  });

  it('filters and searches threads cleanly by status and query', () => {
    const list = [
      baseThread({ id: 't-1', title: '设计出后端架构', updatedAt: 3000 }),
      baseThread({ id: 't-2', title: '用户画像验证', status: 'running', decisions: [], updatedAt: 5000 }),
      baseThread({ id: 't-3', title: '旧版本归档', status: 'archived', decisions: [], updatedAt: 9000 }),
    ];

    expect(filterThreads(list, 'all').map((t) => t.id)).toEqual(['t-2', 't-1']);
    expect(filterThreads(list, 'needs_input').map((t) => t.id)).toEqual(['t-1']);
    expect(filterThreads(list, 'archived').map((t) => t.id)).toEqual(['t-3']);
    expect(filterThreads(list, 'all', 'schema.sql').map((t) => t.id)).toEqual(['t-2', 't-1']);
    expect(filterThreads(list, 'all', '画像').map((t) => t.id)).toEqual(['t-2']);
  });

  it('extracts fenced code blocks cleanly for one-click artifact promotion', () => {
    const md = '建议表结构如下：\n\n```sql\nCREATE TABLE a (id INT);\n```\n\n接口配置：\n```yaml\nopenapi: 3.1.0\n```';
    const blocks = extractCodeBlocks(md);
    expect(blocks).toHaveLength(2);
    expect(blocks[0]).toMatchObject({ kind: 'sql', title: 'schema-1.sql' });
    expect(blocks[1]).toMatchObject({ kind: 'api', title: 'spec-2.yaml' });
  });

  it('builds readable summary lines, tab labels, and age strings', () => {
    const t = baseThread();
    expect(threadSummaryLine(t)).toContain('schema.sql');
    expect(availableWorkbenchTabs(t).map((tab) => tab.id)).toEqual([
      'diagram',
      'artifacts',
      'decisions',
      'context',
    ]);
    expect(formatThreadAge(10_000, 15_000)).toBe('刚刚');
    expect(formatThreadAge(0, 12 * 60_000)).toBe('12m');
    expect(formatThreadAge(0, 3 * 3_600_000)).toBe('3h');
  });
});
