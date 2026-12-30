export type TimescaleId = 'seconds' | 'minutes' | 'days' | 'weeks';
export type HostMode = 'detail' | 'inline';
export type PreviewLocale = 'zh' | 'en';

export type ScaleMeta = {
  id: TimescaleId;
  label: Record<PreviewLocale, string>;
  span: Record<PreviewLocale, string>;
  artifactName: string;
  artifactKind: Record<PreviewLocale, string>;
  tagline: Record<PreviewLocale, string>;
  principle: Record<PreviewLocale, string>;
};

export const TIMESCALE_META: ScaleMeta[] = [
  {
    id: 'seconds',
    label: { zh: '秒级生成', en: 'Seconds' },
    span: { zh: '~18 秒', en: '~18s' },
    artifactName: 'api-contract.md',
    artifactKind: { zh: '实时流式草稿', en: 'Streaming draft' },
    tagline: {
      zh: '用户在场等待，最怕“假死转圈”和文本乱跳。',
      en: 'The user watches live. Clarity of incoming structure beats fake spinners.',
    },
    principle: {
      zh: '骨架先行 → 逐块落定（streaming → solid）→ 实时速率与停止/保留控制',
      en: 'Skeleton first → block-by-block settling → live rate and instant stop control',
    },
  },
  {
    id: 'minutes',
    label: { zh: '分钟构建', en: 'Minutes' },
    span: { zh: '~12 分钟', en: '~12m' },
    artifactName: 'schema.sql',
    artifactKind: { zh: '多轮自检产物', en: 'Iterative build' },
    tagline: {
      zh: 'AI 在查资料、写初稿、做校验、改 Bug，用户不需要看满屏日志。',
      en: 'Background checks and revisions run while the user wants concise checkpoints.',
    },
    principle: {
      zh: '紧凑 4 步进度轨 + 点击任意步骤切换对应版本的红绿 Diff',
      en: 'Compact 4-pass rail + click any pass to inspect its exact diff',
    },
  },
  {
    id: 'days',
    label: { zh: '跨日协作', en: 'Days' },
    span: { zh: '3 天', en: '3 days' },
    artifactName: 'profile_eval_q1.md',
    artifactKind: { zh: '异步接力报告', en: 'Multi-session report' },
    tagline: {
      zh: '昨天停在哪？谁交接了什么？有没有卡在等我拍板的结论？',
      en: 'Answers three questions on return: where it paused, who touched it, what waits on you.',
    },
    principle: {
      zh: '按天折叠时间轴 + 断点接续摘要 + 内联人工确认门禁',
      en: 'Day-grouped milestones + handoff summaries + inline approval gate',
    },
  },
  {
    id: 'weeks',
    label: { zh: '周月演进', en: 'Weeks' },
    span: { zh: '6 周 · 4 版', en: '6 wks · 4 rev' },
    artifactName: 'ai-act-readiness',
    artifactKind: { zh: '活方法论 / Skill', en: 'Living methodology' },
    tagline: {
      zh: '一个 Artifact 如何从模糊想法，经由真实项目实战长成可复用规范。',
      en: 'Traces how a rough concept matures into a verified, reusable methodology.',
    },
    principle: {
      zh: '版本谱系轨（v0.1 → v2.1）+ 成熟度阶梯 + 每次演进的触发证据',
      en: 'Lineage rail (v0.1 → v2.1) + maturity ladder + evidence behind each bump',
    },
  },
];

/* ---- 1. Seconds: Streaming sections ------------------------------------ */

export type StreamSection = {
  id: string;
  heading: string;
  lines: string[];
  etaSec: string;
};

export const STREAM_SECTIONS: StreamSection[] = [
  {
    id: 'sec-overview',
    heading: '## 1. Endpoints Overview',
    etaSec: '0.0s – 4.2s',
    lines: [
      'GET  /api/workspaces/:wsId/threads',
      'POST /api/workspaces/:wsId/threads',
      'POST /api/threads/:id/messages/stream',
    ],
  },
  {
    id: 'sec-auth',
    heading: '## 2. Auth & Scope Contract',
    etaSec: '4.2s – 9.1s',
    lines: [
      'Bearer session cookie · Workspace membership verified per request',
      'Rate limit: 120 req/min per tenant · SSE stream exempt from idle timeout',
    ],
  },
  {
    id: 'sec-errors',
    heading: '## 3. Typed Failure Shapes',
    etaSec: '9.1s – 14.0s',
    lines: [
      '{ ok: false, kind: "conflict" | "forbidden" | "rate_limited", retryable }',
      'Never echo raw upstream tokens or SQL constraint details to clients.',
    ],
  },
  {
    id: 'sec-sse',
    heading: '## 4. Stream Frame Example',
    etaSec: '14.0s – 17.8s',
    lines: [
      'event: delta   data: {"text":"模块化单体优先于过早微服务"}',
      'event: done    data: {"artifactId":"art-api","version":1}',
    ],
  },
];

/* ---- 2. Minutes: Iterative passes with diffs --------------------------- */

export type BuildPass = {
  id: string;
  step: string;
  title: Record<PreviewLocale, string>;
  elapsed: string;
  status: 'done' | 'verified';
  summary: Record<PreviewLocale, string>;
  checks: Record<PreviewLocale, string[]>;
  added: number;
  removed: number;
  diff: { kind: 'ctx' | 'add' | 'del'; text: string }[];
};

export const BUILD_PASSES: BuildPass[] = [
  {
    id: 'pass-1',
    step: '01',
    title: { zh: '读取上下文', en: 'Read context' },
    elapsed: '00:00 – 01:40',
    status: 'done',
    summary: {
      zh: '扫描 PRD v2、eval-log.csv 与现有 server/ 路由结构，提取核心实体关系。',
      en: 'Scanned PRD v2, eval-log.csv, and existing server/ routes to map core entities.',
    },
    checks: {
      zh: ['识别 4 个核心对象：Workspace / Thread / Message / Artifact', '确认目标规模：50k DAU · 峰值 800 QPS'],
      en: ['Found 4 core entities: Workspace / Thread / Message / Artifact', 'Target load: 50k DAU · 800 peak QPS'],
    },
    added: 0,
    removed: 0,
    diff: [
      { kind: 'ctx', text: '-- Context snapshot locked (3 sources)' },
      { kind: 'ctx', text: '-- PRD v2.md · eval-log.csv · server/router.ts' },
    ],
  },
  {
    id: 'pass-2',
    step: '02',
    title: { zh: '生成初稿 DDL', en: 'Draft DDL' },
    elapsed: '01:40 – 05:10',
    status: 'done',
    summary: {
      zh: '输出 PostgreSQL 16 基础 4 张表与外键级联删除策略（v0.1）。',
      en: 'Generated initial 4-table PostgreSQL 16 schema with cascading deletes (v0.1).',
    },
    checks: {
      zh: ['语法校验通过（pg-parser）', '发现 1 项隐患：Workspace 首页查询缺状态索引'],
      en: ['Syntax check passed (pg-parser)', 'Flagged 1 issue: missing Workspace list status index'],
    },
    added: 18,
    removed: 0,
    diff: [
      { kind: 'add', text: 'CREATE TABLE threads (' },
      { kind: 'add', text: '  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),' },
      { kind: 'add', text: '  workspace_id  UUID NOT NULL REFERENCES workspaces(id),' },
      { kind: 'add', text: '  title         TEXT NOT NULL,' },
      { kind: 'add', text: "  status        TEXT NOT NULL DEFAULT 'active'," },
      { kind: 'add', text: '  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()' },
      { kind: 'add', text: ');' },
    ],
  },
  {
    id: 'pass-3',
    step: '03',
    title: { zh: '自检与修订', en: 'Validate & revise' },
    elapsed: '05:10 – 09:45',
    status: 'done',
    summary: {
      zh: '补齐 active_gate 直读字段、产物 version 溯源与复合索引（v0.2）。',
      en: 'Added active_gate JSONB field, artifact version provenance, and composite index (v0.2).',
    },
    checks: {
      zh: ['首页列表查询 P95 预计从 42ms → 4ms', '所有 Artifact 版本均可回溯至 source_turn'],
      en: ['Workspace list P95 projected 42ms → 4ms', 'Every artifact revision traces back to source_turn'],
    },
    added: 6,
    removed: 2,
    diff: [
      { kind: 'ctx', text: 'CREATE TABLE threads (' },
      { kind: 'ctx', text: '  workspace_id  UUID NOT NULL REFERENCES workspaces(id),' },
      { kind: 'add', text: '  active_gate   JSONB, -- 阻塞门禁直读，免联表扫描' },
      { kind: 'ctx', text: '  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()' },
      { kind: 'ctx', text: ');' },
      { kind: 'del', text: '  type          TEXT NOT NULL,' },
      { kind: 'add', text: "  kind          TEXT NOT NULL CHECK (kind IN ('sql','code','md','api'))," },
      { kind: 'add', text: '  source_turn   UUID,  -- 溯源至产生该版本的对话轮次' },
      { kind: 'add', text: 'CREATE INDEX idx_threads_ws_updated ON threads (workspace_id, updated_at DESC);' },
    ],
  },
  {
    id: 'pass-4',
    step: '04',
    title: { zh: '落盘定稿', en: 'Finalize draft' },
    elapsed: '09:45 – 11:52',
    status: 'verified',
    summary: {
      zh: '已写入 Workspace Artifacts，等待人工审阅或直接合入迁移脚本（v1.0）。',
      en: 'Saved to Workspace Artifacts, ready for human review or migration export (v1.0).',
    },
    checks: {
      zh: ['外键约束 100% 闭合', '迁移可回滚脚本已附带', '耗时 11m 52s · 3 次自动修订'],
      en: ['100% FK integrity verified', 'Rollback migration attached', 'Elapsed 11m 52s · 3 revisions'],
    },
    added: 2,
    removed: 0,
    diff: [
      { kind: 'ctx', text: '-- Verified v1.0 · Ready to accept into Workspace Files' },
      { kind: 'add', text: 'CREATE INDEX idx_artifacts_thread ON thread_artifacts (thread_id, updated_at DESC);' },
      { kind: 'add', text: '-- Rollback: DROP TABLE thread_artifacts, threads;' },
    ],
  },
];

/* ---- 3. Days: Cross-session collaboration ------------------------------ */

export type DayEntry = {
  id: string;
  dayLabel: string;
  date: string;
  headline: Record<PreviewLocale, string>;
  actor: string;
  state: 'done' | 'gate' | 'active';
  bullets: Record<PreviewLocale, string[]>;
  artifactDelta: Record<PreviewLocale, string>;
};

export const DAY_ENTRIES: DayEntry[] = [
  {
    id: 'day-1',
    dayLabel: 'Day 1',
    date: 'Dec 28',
    headline: { zh: '确定评测协议与样本范围', en: 'Locked evaluation protocol & sample set' },
    actor: 'Ceaser · Protocol Reviewer',
    state: 'done',
    bullets: {
      zh: [
        '收集 200 条跨月真实对话作为回测样本',
        '定义 3 个核心指标：一次命中率、误触发率、隐私越界数',
      ],
      en: [
        'Curated 200 multi-month conversation replays',
        'Defined 3 metrics: first-hit accuracy, stale false-positive rate, privacy leaks',
      ],
    },
    artifactDelta: { zh: '新建骨架 v0.1 · +2 章节', en: 'Created skeleton v0.1 · +2 sections' },
  },
  {
    id: 'day-2',
    dayLabel: 'Day 2',
    date: 'Dec 29',
    headline: { zh: '跑完 7d / 14d / 30d 半衰期对照实验', en: 'Completed 7d / 14d / 30d decay ablation' },
    actor: 'Boundary Table Scribe · Compute',
    state: 'done',
    bullets: {
      zh: [
        '7 天半衰期：命中率 78.2% · 误触发 4.1%（遗忘过快）',
        '14 天半衰期：命中率 84.6% · 误触发 6.3%（综合最优）',
        '30 天半衰期：命中率 81.0% · 误触发 14.8%（旧偏好污染）',
      ],
      en: [
        '7d half-life: 78.2% hit · 4.1% stale FP (forgets too early)',
        '14d half-life: 84.6% hit · 6.3% stale FP (best balance)',
        '30d half-life: 81.0% hit · 14.8% stale FP (stale drift)',
      ],
    },
    artifactDelta: { zh: '更新结果表 v0.6 · +1 图表 + 原始日志链接', en: 'Updated results v0.6 · +1 table & log link' },
  },
  {
    id: 'day-3',
    dayLabel: 'Day 3',
    date: 'Today',
    headline: { zh: '等待拍板默认参数，即可冻结报告', en: 'Awaiting default parameter sign-off to freeze' },
    actor: 'Protocol Reviewer → Ceaser',
    state: 'gate',
    bullets: {
      zh: [
        '建议将「14 天半衰期 + 显式声明永不衰减」写入最终结论',
        '待你确认后自动同步至 Workspace 规范文档并标为 Ready',
      ],
      en: [
        'Recommends locking "14-day half-life + explicit prefs never decay"',
        'Once approved, syncs to Workspace spec and marks report Ready',
      ],
    },
    artifactDelta: { zh: '草稿 v0.9 · 距冻结仅剩 1 项人工确认', en: 'Draft v0.9 · 1 approval left to freeze' },
  },
];

/* ---- 4. Weeks: Long-horizon living methodology lineage ----------------- */

export type LineageVersion = {
  id: string;
  version: string;
  week: string;
  stage: Record<PreviewLocale, string>;
  maturity: 'seed' | 'draft' | 'accepted' | 'verified';
  title: Record<PreviewLocale, string>;
  trigger: Record<PreviewLocale, string>;
  changes: Record<PreviewLocale, string[]>;
  adoptedBy: Record<PreviewLocale, string>;
};

export const LINEAGE_VERSIONS: LineageVersion[] = [
  {
    id: 'v01',
    version: 'v0.1',
    week: 'W1',
    stage: { zh: '灵感种子', en: 'Seed' },
    maturity: 'seed',
    title: { zh: '从一条 Thread 总结的初步检查清单', en: 'Initial checklist extracted from a thread' },
    trigger: { zh: '客户评审中临时被问到 EU AI Act 风险等级划分', en: 'Customer review asked for EU AI Act risk tiering' },
    changes: {
      zh: ['列下 6 条粗略的风险分类问题', '尚无引用法条与输出模板'],
      en: ['Listed 6 rough risk-tiering questions', 'No legal citations or output template yet'],
    },
    adoptedBy: { zh: '仅个人笔记引用', en: 'Personal note only' },
  },
  {
    id: 'v04',
    version: 'v0.4',
    week: 'W2',
    stage: { zh: '结构草案', en: 'Draft' },
    maturity: 'draft',
    title: { zh: '补齐风险分类矩阵与条款映射', en: 'Added risk matrix & article mappings' },
    trigger: { zh: '在 Onda Lab 两个原型项目里试跑后发现缺少证据字段', en: 'Pilot on 2 Onda Lab prototypes exposed missing evidence fields' },
    changes: {
      zh: ['新增 Prohibited / High-risk / Limited / Minimal 四档判定规则', '每条判定强制挂接 evidence_ref 与责任人'],
      en: ['Added 4-tier classification rules', 'Required evidence_ref and owner per finding'],
    },
    adoptedBy: { zh: '2 个项目试运行', en: '2 pilot projects' },
  },
  {
    id: 'v10',
    version: 'v1.0',
    week: 'W4',
    stage: { zh: '正式规范', en: 'Accepted' },
    maturity: 'accepted',
    title: { zh: '升级为团队可复用的 Readiness Skill', en: 'Promoted to reusable Readiness Skill' },
    trigger: { zh: 'Protocol Reviewer 与法务顾问完成双签校验', en: 'Dual sign-off by Protocol Reviewer and counsel' },
    changes: {
      zh: ['固化输入前置条件、分步审查流程与标准交付模板', '增加缺失证据时的不确定性降级策略'],
      en: ['Formalized preconditions, step flow, and report template', 'Added uncertainty downgrade when evidence is missing'],
    },
    adoptedBy: { zh: '1 个 Workspace · 3 位 Coworker 挂载', en: '1 Workspace · 3 Coworkers attached' },
  },
  {
    id: 'v21',
    version: 'v2.1',
    week: 'W6',
    stage: { zh: '实战验证', en: 'Verified' },
    maturity: 'verified',
    title: { zh: '吸收 3 次审计反馈，精简误报项', en: 'Refined from 3 real audits, reduced false alarms' },
    trigger: { zh: '3 次真实合规预审中发现低风险工具频繁触发人工升级', en: '3 real pre-audits flagged noisy escalations on minimal-risk tools' },
    changes: {
      zh: ['拆分「必审红线」与「建议项」，误报升级率下降 62%', '补全 GPAI 模型披露速查表与导出清单'],
      en: ['Split mandatory blockers vs advisories (-62% noisy escalations)', 'Added GPAI disclosure quick-sheet & export checklist'],
    },
    adoptedBy: { zh: '3 个项目 · 已被外部仓库同步', en: '3 projects · synced to external repo' },
  },
];
