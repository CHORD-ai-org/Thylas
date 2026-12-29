import type { CotLocale } from '../../../components/cot/types';
import type { InboxChannel, InboxItem } from './types';

export const CHANNEL_LABEL: Record<CotLocale, Record<InboxChannel, string>> = {
  zh: {
    official: '官方通知',
    coworker: 'Coworker',
    coworkers: 'Coworkers',
    human: '真人同事',
    external: '外部第三方',
  },
  en: {
    official: 'Official',
    coworker: 'Coworker',
    coworkers: 'Coworkers',
    human: 'People',
    external: 'External',
  },
};

export const INBOX_ITEMS: InboxItem[] = [
  {
    id: 'ib-welcome',
    channel: 'official',
    priority: 'normal',
    initialState: 'read',
    timeAgo: '20h',
    title: { zh: 'Welcome to Thylas', en: 'Welcome to Thylas' },
    preview: {
      zh: '观看 4 分钟快速引导并查看核心资源',
      en: 'Watch an introductory walkthrough',
    },
    sender: { name: 'Thylas', subtitle: 'Official release' },
    payload: {
      zh: {
        kind: 'official',
        subtitle: '观看一段简短引导视频，快速掌握 Thread、Coworker、Move UP 与统一收件箱。',
        heroCaption: 'Thylas · One place to think, delegate, and review',
        heroDuration: '03:59',
        body: '收件箱现已聚合官方公告、单个 Coworker 审批、多成员协作分歧、真人提及以及外部连接器事件。使用 J / K 切换条目，E 标记完成，F 打开级联筛选菜单。',
        resources: [
          { label: 'Work Agent System & Move UP 架构总纲', meta: 'docs/new-era' },
          { label: 'Component – Bus – Aggregate 规范', meta: 'Line 1 · v0.1' },
          { label: 'Coworker Memory 研究挖掘 Checkpoint 1', meta: 'Line 2' },
        ],
      },
      en: {
        kind: 'official',
        subtitle: 'Watch an introductory video and access a curated list of resources below.',
        heroCaption: 'Thylas · One place to think, delegate, and review',
        heroDuration: '03:59',
        body: 'Inbox unifies official updates, 1:1 coworker approvals, crew disputes, mentions from teammates, and external connector events. Press J / K to move, E to archive, and F to filter.',
        resources: [
          { label: 'Work Agent System & Move UP overview', meta: 'docs/new-era' },
          { label: 'Component – Bus – Aggregate spec', meta: 'Line 1 · v0.1' },
          { label: 'Coworker Memory Checkpoint 1', meta: 'Line 2' },
        ],
      },
    },
  },
  {
    id: 'ib-cw-approval',
    channel: 'coworker',
    priority: 'attention',
    initialState: 'unread',
    timeAgo: '4m',
    title: { zh: 'Protocol Reviewer', en: 'Protocol Reviewer' },
    preview: {
      zh: '需要 L2 审批：Chunk A 设计原则提案',
      en: 'Needs L2 approval: Chunk A proposal',
    },
    sender: {
      name: 'Protocol Reviewer',
      subtitle: 'Research · cw-reviewer',
      coworkerIds: ['cw-reviewer'],
    },
    sourceRef: { kind: 'coworker', label: 'Protocol Reviewer' },
    payload: {
      zh: {
        kind: 'coworker',
        scope: 'Research · Self ∩ WS ∩ Project',
        summary: '在审查 protocol-v3.pdf §3.4 时发现缺少对照组漂移 witness。已生成结构化 MemTX Proposal，不会直接覆写共享主题文档。',
        approvalTier: 'L2',
        diffTarget: 'gsc.propose_chunk_update · Chunk A (v12)',
        diffLines: [
          { type: 'del', text: 'Accept protocol runs when minor metadata fields are omitted.' },
          { type: 'add', text: 'Mark runs with missing control-group witnesses as unverifiable.' },
          { type: 'add', text: 'Require explicit human sign-off before promoting to shared baseline.' },
        ],
        canApprove: true,
        canReply: true,
      },
      en: {
        kind: 'coworker',
        scope: 'Research · Self ∩ WS ∩ Project',
        summary: 'While auditing protocol-v3.pdf §3.4, I found a missing control-group witness. Queued as a structured MemTX proposal without mutating shared memory directly.',
        approvalTier: 'L2',
        diffTarget: 'gsc.propose_chunk_update · Chunk A (v12)',
        diffLines: [
          { type: 'del', text: 'Accept protocol runs when minor metadata fields are omitted.' },
          { type: 'add', text: 'Mark runs with missing control-group witnesses as unverifiable.' },
          { type: 'add', text: 'Require explicit human sign-off before promoting to shared baseline.' },
        ],
        canApprove: true,
        canReply: true,
      },
    },
  },
  {
    id: 'ib-crew-challenge',
    channel: 'coworkers',
    priority: 'attention',
    initialState: 'unread',
    timeAgo: '18m',
    title: { zh: 'Boundary Crew', en: 'Boundary Crew' },
    preview: {
      zh: 'Challenge：第 4 行边界样本缺少负对照',
      en: 'Challenge on row 4 witness evidence',
    },
    sender: {
      name: 'Boundary Crew',
      subtitle: 'Protocol Reviewer + Scribe',
      coworkerIds: ['cw-reviewer', 'cw-scribe'],
    },
    sourceRef: { kind: 'thread', label: 'Boundary Table v2' },
    payload: {
      zh: {
        kind: 'coworkers',
        topology: 'Shared Blackboard · CAS locked',
        primitive: 'Challenge',
        summary: 'Protocol Reviewer 对 Boundary Table Scribe 提交的 row-4 发起有据质疑，已挂载未决 Dispute 等待补证或人工裁决。',
        disputeNote: 'row-4 将估算值标注为 verified edge，但缺乏对应的 eval-log 负对照记录。',
        cot: [
          { id: 'ic-1', category: 'coworker', action: 'coworker.delegate', status: 'done', label: '委派起草边界表', target: 'Boundary Table Scribe', durationMs: 800, expandable: false },
          { id: 'ic-2', category: 'coworker', action: 'topology.switch', status: 'done', label: '切换拓扑', mono: 'Orchestrator → Blackboard', durationMs: 1_100, expandable: false },
          { id: 'ic-3', category: 'coworker', action: 'coworker.challenge', status: 'active', label: '发起质疑', target: 'missing negative control (row-4)', tag: { label: 'Challenge', tone: 'error' }, durationMs: 3_600, expandable: false },
        ],
      },
      en: {
        kind: 'coworkers',
        topology: 'Shared Blackboard · CAS locked',
        primitive: 'Challenge',
        summary: 'Protocol Reviewer raised an evidence-backed Challenge against row-4 drafted by Boundary Table Scribe. Dispute opened pending witness or ruling.',
        disputeNote: 'Row 4 marked an estimated value as a verified edge without a negative-control log entry.',
        cot: [
          { id: 'ic-1', category: 'coworker', action: 'coworker.delegate', status: 'done', label: 'Delegated draft', target: 'Boundary Table Scribe', durationMs: 800, expandable: false },
          { id: 'ic-2', category: 'coworker', action: 'topology.switch', status: 'done', label: 'Switched topology', mono: 'Orchestrator → Blackboard', durationMs: 1_100, expandable: false },
          { id: 'ic-3', category: 'coworker', action: 'coworker.challenge', status: 'active', label: 'Challenged', target: 'missing negative control (row-4)', tag: { label: 'Challenge', tone: 'error' }, durationMs: 3_600, expandable: false },
        ],
      },
    },
  },
  {
    id: 'ib-human-mention',
    channel: 'human',
    priority: 'normal',
    initialState: 'unread',
    timeAgo: '2h',
    title: { zh: 'Lin Chen', en: 'Lin Chen' },
    preview: {
      zh: '在 board-forecast.md 中 @ 了你',
      en: '@mentioned you in board-forecast.md',
    },
    sender: { name: 'Lin Chen', subtitle: 'Onda Lab', initials: 'LC' },
    sourceRef: { kind: 'artifact', label: 'board-forecast.md' },
    payload: {
      zh: {
        kind: 'human',
        mentionContext: 'board-forecast.md · rev 9 · 评论线程',
        body: '“@you Q3 源表刚更新到 v7，留存率假设从 88% 调整为 79%。在明天早会同步前，方便确认一下是否要把 exec-summary 里的风险提示一起刷新？”',
        actionLabel: '打开文档',
        canReply: true,
      },
      en: {
        kind: 'human',
        mentionContext: 'board-forecast.md · rev 9 · comment thread',
        body: '“@you Q3 source data moved to v7 and retention shifted from 88% to 79%. Mind confirming if we should refresh the risk bullets in exec-summary before tomorrow’s review?”',
        actionLabel: 'Open artifact',
        canReply: true,
      },
    },
  },
  {
    id: 'ib-ext-gcal',
    channel: 'external',
    priority: 'attention',
    initialState: 'unread',
    timeAgo: '5h',
    title: { zh: 'Google Calendar', en: 'Google Calendar' },
    preview: {
      zh: '连接器降级：OAuth 令牌已过期',
      en: 'Degraded: OAuth token expired',
    },
    sender: { name: 'Google Calendar', subtitle: 'connector.google-calendar', service: 'gcal' },
    sourceRef: { kind: 'connector', label: 'Connect · Google Calendar' },
    payload: {
      zh: {
        kind: 'external',
        service: 'gcal',
        health: 'degraded',
        reasonCode: 'oauth_token_expired',
        summary: '遵循诚实健康自检规则：只读元数据仍可查看，但实时日程拉取已暂停。未在任何 Run 中返回陈旧缓存伪装正常。',
        fields: [
          { key: 'Component', value: 'connector.google-calendar' },
          { key: 'Mode', value: 'read-only · reference-backed' },
          { key: 'Impact', value: '2 active threads cannot check launch dates' },
        ],
        ctaLabel: '重新授权 OAuth',
      },
      en: {
        kind: 'external',
        service: 'gcal',
        health: 'degraded',
        reasonCode: 'oauth_token_expired',
        summary: 'Per honest health() rules, metadata stays readable while live event fetches are paused. No stale cached events are served as live.',
        fields: [
          { key: 'Component', value: 'connector.google-calendar' },
          { key: 'Mode', value: 'read-only · reference-backed' },
          { key: 'Impact', value: '2 active threads cannot check launch dates' },
        ],
        ctaLabel: 'Reconnect OAuth',
      },
    },
  },
  {
    id: 'ib-cw-drift',
    channel: 'coworker',
    priority: 'normal',
    initialState: 'read',
    timeAgo: '1d',
    title: { zh: 'Boundary Table Scribe', en: 'Boundary Table Scribe' },
    preview: {
      zh: '主动弃权：q3-metrics.csv 版本漂移',
      en: 'Abstained: q3-metrics.csv drifted',
    },
    sender: {
      name: 'Boundary Table Scribe',
      subtitle: 'Research · cw-scribe',
      coworkerIds: ['cw-scribe'],
    },
    sourceRef: { kind: 'note', label: 'q3-metrics.csv' },
    payload: {
      zh: {
        kind: 'coworker',
        scope: 'Research · Reference-Anchored Memory',
        summary: '检索到的记忆锚定在旧版本上。依据 SC-4 诚实弃权策略，已主动暂停引用该毛利率结论并等待重读最新切片。',
        driftNotice: { source: 'q3-metrics.csv', fromRev: 'v4', toRev: 'v7' },
        canApprove: false,
        canReply: true,
      },
      en: {
        kind: 'coworker',
        scope: 'Research · Reference-Anchored Memory',
        summary: 'Retrieved memory was anchored to an older revision. Per SC-4 abstention rules, I paused citing that margin figure until the new slice is read.',
        driftNotice: { source: 'q3-metrics.csv', fromRev: 'v4', toRev: 'v7' },
        canApprove: false,
        canReply: true,
      },
    },
  },
  {
    id: 'ib-ext-github',
    channel: 'external',
    priority: 'normal',
    initialState: 'read',
    timeAgo: '1d',
    title: { zh: 'GitHub', en: 'GitHub' },
    preview: {
      zh: 'PR #142 检查通过，等待合并审阅',
      en: 'PR #142 checks passed · ready for review',
    },
    sender: { name: 'GitHub', subtitle: 'mcp.github', service: 'github' },
    sourceRef: { kind: 'connector', label: 'PR #142' },
    payload: {
      zh: {
        kind: 'external',
        service: 'github',
        health: 'active',
        summary: '来自外部仓库的只读事件通知：CI 全部通过，改动涉及预览沙盒原语与路由注册。',
        fields: [
          { key: 'Repo', value: 'chord/thylas' },
          { key: 'Checks', value: 'typecheck · lint · build ✓' },
          { key: 'Branch', value: 'feat/preview-craft → main' },
        ],
        ctaLabel: '在 GitHub 查看',
      },
      en: {
        kind: 'external',
        service: 'github',
        health: 'active',
        summary: 'Read-only repository event: CI passed on the preview craft primitives and router updates.',
        fields: [
          { key: 'Repo', value: 'chord/thylas' },
          { key: 'Checks', value: 'typecheck · lint · build ✓' },
          { key: 'Branch', value: 'feat/preview-craft → main' },
        ],
        ctaLabel: 'View on GitHub',
      },
    },
  },
];

export const WHATS_NEW_ITEM: InboxItem = {
  id: 'ib-whats-new',
  channel: 'official',
  priority: 'normal',
  initialState: 'read',
  timeAgo: 'new',
  title: { zh: "What's new in Thylas", en: "What's new in Thylas" },
  preview: {
    zh: '统一的思考、委派、记忆与审批空间',
    en: 'One place to plan, build, and ship',
  },
  sender: { name: 'Thylas', subtitle: 'December 2026' },
  payload: {
    zh: {
      kind: 'official',
      subtitle: '2026 年 12 月更新摘要 · New Era 收敛里程碑',
      heroCaption: 'Thylas · Linear-grade interaction craft',
      heroDuration: 'Release notes',
      body: '本月完成三大里程碑：Coworker Living Desk 与双层头像管线落地、通用 OAuth 2.0 PKCE 连接器底座上线、以及 Component–Bus–Aggregate 与 Move UP 交互原型收敛。',
      resources: [
        { label: '打开 Coworker CoT 原型', meta: '/preview/coworkercot' },
        { label: '打开 Move UP 交互原型', meta: '/preview/moveup' },
      ],
    },
    en: {
      kind: 'official',
      subtitle: 'December 2026 update · New Era convergence',
      heroCaption: 'Thylas · Linear-grade interaction craft',
      heroDuration: 'Release notes',
      body: 'Highlights this month: Coworker Living Desk & hybrid avatar pipeline, live OAuth 2.0 PKCE connector foundation, and new Component–Bus–Aggregate & Move UP visual prototypes.',
      resources: [
        { label: 'Open Coworker CoT preview', meta: '/preview/coworkercot' },
        { label: 'Open Move UP preview', meta: '/preview/moveup' },
      ],
    },
  },
};
