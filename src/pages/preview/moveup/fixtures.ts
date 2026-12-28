import type { CotItem, CotLocale } from '../../../components/cot/types';
import type {
  AggregateMemberRef,
  MoveUpProposalModel,
  MoveUpStage,
} from '../../../components/moveup/types';

export type MoveUpSampleId = 'l4' | 'l5' | 'restraint';

export type MoveUpSampleSpec = {
  id: MoveUpSampleId;
  tabLabel: Record<CotLocale, string>;
  threadTitle: Record<CotLocale, string>;
  userPrompt: Record<CotLocale, string>;
  assistantIntro: Record<CotLocale, string>;
  cotItems?: Record<CotLocale, CotItem[]>;
  baseMembers: AggregateMemberRef[];
  attachedMembers?: AggregateMemberRef[];
  proposal?: Record<CotLocale, MoveUpProposalModel>;
  cp3Patch?: Record<CotLocale, { stageId: string; note: string; revisedGoal: string }>;
  restraintCards?: Record<
    CotLocale,
    Array<{
      id: string;
      level: 'L1' | 'L2/L3';
      prompt: string;
      outcome: string;
      verdict: string;
      whyNotMoveUp: string;
      cot?: CotItem[];
    }>
  >;
};

const profileStagesZh: MoveUpStage[] = [
  {
    id: 'st-1',
    index: 1,
    title: '概念奠基',
    goal: '明确 Profile 的定义、边界与核心目标',
    status: 'done',
    actor: 'Protocol Reviewer',
    gate: '人工确认边界定义后进入建模',
  },
  {
    id: 'st-2',
    index: 2,
    title: '画像建模',
    goal: '建立维度体系、数据结构与信息组织方式',
    status: 'active',
    actor: 'Boundary Table Scribe',
    gate: '需通过字段与不确定性标记检查',
  },
  {
    id: 'st-3',
    index: 3,
    title: '画像构建',
    goal: '从用户输入、交互历史与外部资料抽取 Profile',
    status: 'pending',
    actor: 'Profile Builder',
    gate: '先确认数据源授权范围',
  },
  {
    id: 'st-4',
    index: 4,
    title: '演化机制',
    goal: '持续更新、纠偏、验证与时间失效管理',
    status: 'pending',
    actor: 'Purpose Steward',
  },
  {
    id: 'st-5',
    index: 5,
    title: 'Agent 集成',
    goal: '让 Global Agent 按权限读取并改变行为',
    status: 'pending',
  },
  {
    id: 'st-6',
    index: 6,
    title: '产品化交付',
    goal: '完成用户可理解、可检查、可修改的界面体验',
    status: 'pending',
    gate: '人类最终验收',
  },
];

const profileStagesEn: MoveUpStage[] = [
  {
    id: 'st-1',
    index: 1,
    title: 'Conceptual Foundation',
    goal: 'Define Profile scope, boundaries, and core goals',
    status: 'done',
    actor: 'Protocol Reviewer',
    gate: 'Human sign-off on boundary spec',
  },
  {
    id: 'st-2',
    index: 2,
    title: 'Profile Modeling',
    goal: 'Design dimensions, schema, and information structure',
    status: 'active',
    actor: 'Boundary Table Scribe',
    gate: 'Pass field & uncertainty-marker review',
  },
  {
    id: 'st-3',
    index: 3,
    title: 'Profile Construction',
    goal: 'Extract profile signals from user inputs, history & sources',
    status: 'pending',
    actor: 'Profile Builder',
    gate: 'Confirm source grants first',
  },
  {
    id: 'st-4',
    index: 4,
    title: 'Profile Evolution',
    goal: 'Update, correct, verify, and supersede stale claims',
    status: 'pending',
    actor: 'Purpose Steward',
  },
  {
    id: 'st-5',
    index: 5,
    title: 'Agent Integration',
    goal: 'Expose governed read access to Global Agent runtime',
    status: 'pending',
  },
  {
    id: 'st-6',
    index: 6,
    title: 'Productization',
    goal: 'Ship inspectable, editable user-facing profile experience',
    status: 'pending',
    gate: 'Final human acceptance',
  },
];

export const MOVEUP_SAMPLES: MoveUpSampleSpec[] = [
  {
    id: 'l4',
    tabLabel: { zh: 'A · 纵轴 L4 建设', en: 'A · Vertical L4' },
    threadTitle: { zh: '用户画像研发 · TIKI TIKI AI', en: 'User Profile R&D · TIKI TIKI AI' },
    userPrompt: {
      zh: '我们要把 TIKI TIKI AI 的用户画像拆成长期研发流程，按阶段沉淀设计文档、验收标准和交接记录。',
      en: 'Let’s turn TIKI TIKI AI user profiling into a multi-phase R&D track with explicit specs, acceptance gates, and handoffs.',
    },
    assistantIntro: {
      zh: '当前请求属于高 Work Persistence，且阶段验收本身就是交付条件——仅靠普通 L1 对话无法承载跨周期状态与交接。建议在当前 Thread 内原地升维：',
      en: 'This carries high Work Persistence where the stages themselves are acceptance criteria. A flat L1 thread cannot track checkpoints or handoffs — proposing an in-place upgrade:',
    },
    cotItems: {
      zh: [
        {
          id: 'mu-a-1',
          category: 'reasoning',
          action: 'thinking',
          status: 'done',
          label: '判断层级红线',
          mono: 'L3 vs L4',
          durationMs: 1_200,
          detail: {
            kind: 'thought',
            text: '若替换掉内部多步编排，仍无法满足用户要求的“分阶段验收与交接”——因此不属于 L3，应提议纵轴升维至 L4。',
          },
        },
        {
          id: 'mu-a-2',
          category: 'gsc',
          action: 'gsc.query',
          status: 'done',
          label: '检索已有架构稿',
          target: '· 2 个 Chunk',
          durationMs: 600,
          expandable: false,
        },
        {
          id: 'mu-a-3',
          category: 'component',
          action: 'component.exec',
          status: 'done',
          label: '预检可装配组件',
          mono: 'bus.discover',
          tag: { label: '2 available', tone: 'ok' },
          durationMs: 400,
          expandable: false,
        },
      ],
      en: [
        {
          id: 'mu-a-1',
          category: 'reasoning',
          action: 'thinking',
          status: 'done',
          label: 'Checked boundary',
          mono: 'L3 vs L4',
          durationMs: 1_200,
          detail: {
            kind: 'thought',
            text: 'Replacing internal orchestration would still miss the requested phase gates and handoffs — qualifies as vertical Move UP to L4.',
          },
        },
        {
          id: 'mu-a-2',
          category: 'gsc',
          action: 'gsc.query',
          status: 'done',
          label: 'Checked architecture notes',
          target: '· 2 chunks',
          durationMs: 600,
          expandable: false,
        },
        {
          id: 'mu-a-3',
          category: 'component',
          action: 'component.exec',
          status: 'done',
          label: 'Probed attachable components',
          mono: 'bus.discover',
          tag: { label: '2 available', tone: 'ok' },
          durationMs: 400,
          expandable: false,
        },
      ],
    },
    baseMembers: [
      { id: 'c-thread', role: 'Conversation', componentKind: 'core.thread', required: true, status: 'active' },
    ],
    attachedMembers: [
      { id: 'c-stages', role: 'Phase Gates', componentKind: 'core.stages', required: true, status: 'attached' },
      { id: 'c-ledger', role: 'Task Ledger', componentKind: 'core.task-ledger', required: true, status: 'attached' },
    ],
    proposal: {
      zh: {
        id: 'prop-l4',
        axis: 'vertical',
        fromLevel: 'L1',
        toLevel: 'L4',
        targetLabel: 'Workflow · 6 Stages',
        reason: '流程阶段与交接本身是验收条件，需跨周期沉淀与人工 Checkpoint',
        gateRule: '仅在确认 Stages 与负责人后原地立项；批准前不创建任何外部任务或修改文件',
        confirmLabel: '确认升维并立项',
        dismissLabel: '保持在 L1 讨论',
        anchoredSummary: '已原地装配 Stage/Checkpoint 与 Task Ledger · rev 2',
        movedDownSummary: '已完成或归档，回落为普通只读对话上下文',
        componentsAdded: ['core.stages', 'core.task-ledger'],
        stages: profileStagesZh,
      },
      en: {
        id: 'prop-l4',
        axis: 'vertical',
        fromLevel: 'L1',
        toLevel: 'L4',
        targetLabel: 'Workflow · 6 Stages',
        reason: 'Phase gates and handoffs are part of the deliverable, spanning multiple sessions',
        gateRule: 'Anchors in place only after you confirm stages and owners; zero external writes beforehand',
        confirmLabel: 'Confirm Move UP',
        dismissLabel: 'Stay at L1',
        anchoredSummary: 'Attached Stage/Checkpoint & Task Ledger · rev 2',
        movedDownSummary: 'Concluded — collapsed back to calm L1 thread context',
        componentsAdded: ['core.stages', 'core.task-ledger'],
        stages: profileStagesEn,
      },
    },
    cp3Patch: {
      zh: {
        stageId: 'st-3',
        note: '在 Stage 02 建模期间，L5 探索发现外部「历史会话存储」尚未完成隐私脱敏字段标注。建议在 Stage 03 增补“脱敏边界校验”前置门禁，而非推倒重排整个六阶段流程。',
        revisedGoal: '先完成隐私脱敏字段校验，再从用户输入、交互历史与外部资料抽取 Profile',
      },
      en: {
        stageId: 'st-3',
        note: 'During Stage 02 modeling, L5 discovery found legacy chat logs lack PII redaction markers. Suggest patching Stage 03 with a redaction precondition instead of rebuilding all 6 stages.',
        revisedGoal: 'Verify PII redaction schema first, then extract profile signals from inputs & history',
      },
    },
  },

  {
    id: 'l5',
    tabLabel: { zh: 'B · 横轴 L5 一致性', en: 'B · Horizontal L5' },
    threadTitle: { zh: '营收下降归因与关联更新', en: 'Revenue Drop Analysis & Sync' },
    userPrompt: {
      zh: '帮我找出本季度营收下降的原因，并把所有受影响的分析文档、预测表和摘要同步更新。',
      en: 'Find out why revenue dropped this quarter and update every affected forecast, memo, and summary.',
    },
    assistantIntro: {
      zh: '任务未显式指明全部目标对象（高 Work Openness）。我已先完成只读空间扫描，在修改任何文件前请先审核下方 Impact Map（影响面清单）：',
      en: 'Target objects were not fully specified (high Work Openness). I ran a read-only workspace scan — please review the Impact Map before any cross-object writes:',
    },
    cotItems: {
      zh: [
        {
          id: 'mu-b-1',
          category: 'reasoning',
          action: 'thinking',
          status: 'done',
          label: '判定高开放度跃迁',
          mono: 'L1 → L5',
          durationMs: 900,
          expandable: false,
        },
        {
          id: 'mu-b-2',
          category: 'component',
          action: 'component.read',
          status: 'done',
          label: '扫描依赖图谱',
          mono: 'workspace.inspect',
          target: '· 4 个关联对象',
          durationMs: 1_700,
          expandable: false,
        },
        {
          id: 'mu-b-3',
          category: 'component',
          action: 'component.health',
          status: 'done',
          label: '健康自检',
          mono: 'health()',
          target: '· Google Calendar',
          tag: { label: 'degraded', tone: 'warn' },
          durationMs: 300,
          expandable: false,
        },
      ],
      en: [
        {
          id: 'mu-b-1',
          category: 'reasoning',
          action: 'thinking',
          status: 'done',
          label: 'Detected high openness',
          mono: 'L1 → L5',
          durationMs: 900,
          expandable: false,
        },
        {
          id: 'mu-b-2',
          category: 'component',
          action: 'component.read',
          status: 'done',
          label: 'Scanned dependency graph',
          mono: 'workspace.inspect',
          target: '· 4 linked objects',
          durationMs: 1_700,
          expandable: false,
        },
        {
          id: 'mu-b-3',
          category: 'component',
          action: 'component.health',
          status: 'done',
          label: 'Health check',
          mono: 'health()',
          target: '· Google Calendar',
          tag: { label: 'degraded', tone: 'warn' },
          durationMs: 300,
          expandable: false,
        },
      ],
    },
    baseMembers: [
      { id: 'c-thread', role: 'Conversation', componentKind: 'core.thread', required: true, status: 'active' },
      { id: 'c-gcal', role: 'Launch Dates', componentKind: 'connector.google-calendar', required: false, status: 'degraded' },
    ],
    attachedMembers: [
      { id: 'c-impact', role: 'Impact Graph', componentKind: 'core.workspace-graph', required: true, status: 'attached' },
      { id: 'c-purpose', role: 'Purpose Doc', componentKind: 'core.purpose-doc', required: true, status: 'attached' },
    ],
    proposal: {
      zh: {
        id: 'prop-l5',
        axis: 'horizontal',
        fromLevel: 'L1',
        toLevel: 'L5',
        targetLabel: 'Workspace · Impact Map',
        reason: '需跨文件、版本漂移与外部连接器确认一致性，防止漏改或误改旧版本',
        gateRule: '仅对你勾选的文档生成联动提案；只读源与降级连接器保持原样，可逐项回滚',
        confirmLabel: '确认影响面并执行更新',
        dismissLabel: '仅输出文字归因（保持 L1）',
        anchoredSummary: '已按确认清单锚定 L5 影响面，进入联动校验',
        movedDownSummary: '一致性更新完成，回落为普通 L1 结论摘要',
        componentsAdded: ['core.workspace-graph', 'core.purpose-doc'],
        impactItems: [
          {
            id: 'imp-1',
            name: 'q3-metrics.csv',
            kind: 'file',
            relation: 'source',
            revision: 'v4',
            driftedTo: 'v7',
            reason: '分析引用的上游源表已由 v4 更新为 v7（仅只读参考，不改源表）',
            selectable: false,
            defaultSelected: false,
          },
          {
            id: 'imp-2',
            name: 'board-forecast.md',
            kind: 'doc',
            relation: 'conflict',
            revision: 'rev 9',
            reason: '预测公式仍假设 Q3 留存率 88%，与新源表 79% 冲突',
            plannedChange: 'Proposed: 修正留存假设并重算 Q4 预测区间',
            selectable: true,
            defaultSelected: true,
          },
          {
            id: 'imp-3',
            name: 'exec-summary.md',
            kind: 'note',
            relation: 'downstream',
            revision: 'rev 5',
            reason: '引用了 board-forecast.md 的结论段落',
            plannedChange: 'Proposed: 同步更新核心归因与风险提示',
            selectable: true,
            defaultSelected: true,
          },
          {
            id: 'imp-4',
            name: 'Google Calendar · 发版节奏',
            kind: 'connector',
            relation: 'readonly',
            degraded: true,
            reason: 'OAuth 令牌过期（health = degraded），无法核实是否因发版延期影响收入',
            selectable: false,
            defaultSelected: false,
          },
        ],
      },
      en: {
        id: 'prop-l5',
        axis: 'horizontal',
        fromLevel: 'L1',
        toLevel: 'L5',
        targetLabel: 'Workspace · Impact Map',
        reason: 'Cross-file drift and connector health must be confirmed before syncing multiple artifacts',
        gateRule: 'Creates linked edits only for checked items. Read-only & degraded sources stay untouched',
        confirmLabel: 'Confirm Impact Map',
        dismissLabel: 'Text diagnosis only (L1)',
        anchoredSummary: 'Impact Map anchored — proceeding with scoped consistency sync',
        movedDownSummary: 'Consistency sync finished — returned to calm L1 summary',
        componentsAdded: ['core.workspace-graph', 'core.purpose-doc'],
        impactItems: [
          {
            id: 'imp-1',
            name: 'q3-metrics.csv',
            kind: 'file',
            relation: 'source',
            revision: 'v4',
            driftedTo: 'v7',
            reason: 'Upstream source moved v4 → v7 (read-only reference, never mutated)',
            selectable: false,
            defaultSelected: false,
          },
          {
            id: 'imp-2',
            name: 'board-forecast.md',
            kind: 'doc',
            relation: 'conflict',
            revision: 'rev 9',
            reason: 'Still assumes 88% Q3 retention vs 79% in v7 source',
            plannedChange: 'Proposed: revise retention assumption and Q4 range',
            selectable: true,
            defaultSelected: true,
          },
          {
            id: 'imp-3',
            name: 'exec-summary.md',
            kind: 'note',
            relation: 'downstream',
            revision: 'rev 5',
            reason: 'Cites board-forecast.md headline numbers',
            plannedChange: 'Proposed: refresh summary bullets & risk note',
            selectable: true,
            defaultSelected: true,
          },
          {
            id: 'imp-4',
            name: 'Google Calendar · launch dates',
            kind: 'connector',
            relation: 'readonly',
            degraded: true,
            reason: 'OAuth expired (degraded) — cannot verify launch-slip hypothesis',
            selectable: false,
            defaultSelected: false,
          },
        ],
      },
    },
  },

  {
    id: 'restraint',
    tabLabel: { zh: 'C · 克制边界 (L1/L3)', en: 'C · Restraint (L1/L3)' },
    threadTitle: { zh: '反向红线：拒绝噪音升维', en: 'Restraint Rules: No Noisy Upgrades' },
    userPrompt: {
      zh: '以下两个常见任务故意停留在最低必要层级，不弹出任何 Move UP 流程提案。',
      en: 'Two common tasks that deliberately remain at the lowest sufficient level — zero Move UP noise.',
    },
    assistantIntro: {
      zh: '依据 CP-1 原则：能停在低层级闭环的任务绝不强行升维。',
      en: 'Per CP-1: never force a workflow upgrade when a lower level closes the task cleanly.',
    },
    baseMembers: [
      { id: 'c-thread', role: 'Conversation', componentKind: 'core.thread', required: true, status: 'active' },
    ],
    restraintCards: {
      zh: [
        {
          id: 'rc-1',
          level: 'L1',
          prompt: '帮我制定一份 30 天的 Rust 异步编程学习计划。',
          outcome: '已输出 4 周主题拆解、推荐阅读与每日练习清单。',
          verdict: '停留在 L1 · 信息本身即交付物',
          whyNotMoveUp: '虽包含多步骤“计划”，但未要求改变任何外部对象状态，也无外部审批交接。',
        },
        {
          id: 'rc-2',
          level: 'L2/L3',
          prompt: '把 budget.xlsx 第 4 列汇总公式改成忽略空白单元格，并核对渲染无报错。',
          outcome: '已完成定位、读取、公式修改、重算与前后校验。',
          verdict: '停留在 L2/L3 · 无需升维 L4 Stages',
          whyNotMoveUp: '即使底层执行了 6 步操作，替换内部编排仍能等价交付，不构成正式流程验收条件。',
          cot: [
            { id: 'rc2-1', category: 'component', action: 'component.read', status: 'done', label: '读取', target: 'budget.xlsx!D1:D48', durationMs: 400, expandable: false },
            { id: 'rc2-2', category: 'component', action: 'component.write', status: 'done', label: '更新公式', target: 'D49', diff: { added: 1, removed: 1 }, durationMs: 900, expandable: false },
            { id: 'rc2-3', category: 'reasoning', action: 'reflection', status: 'done', label: '校验重算结果无 #DIV/0!', durationMs: 600, expandable: false },
          ],
        },
      ],
      en: [
        {
          id: 'rc-1',
          level: 'L1',
          prompt: 'Draft a 30-day learning plan for async Rust.',
          outcome: 'Delivered a 4-week breakdown, readings, and practice exercises.',
          verdict: 'Stays at L1 · information is the deliverable',
          whyNotMoveUp: 'A plan may look structured, yet no external object changes state and no approval stage is required.',
        },
        {
          id: 'rc-2',
          level: 'L2/L3',
          prompt: 'Fix the SUM formula in budget.xlsx column D to ignore blanks and verify recalculation.',
          outcome: 'Located cell, edited formula, recalculated, and verified zero errors.',
          verdict: 'Stays at L2/L3 · no L4 Stages triggered',
          whyNotMoveUp: 'Even with 6 internal steps, swapping the orchestration delivers the exact same artifact — not an L4 workflow.',
          cot: [
            { id: 'rc2-1', category: 'component', action: 'component.read', status: 'done', label: 'Read', target: 'budget.xlsx!D1:D48', durationMs: 400, expandable: false },
            { id: 'rc2-2', category: 'component', action: 'component.write', status: 'done', label: 'Patched formula', target: 'D49', diff: { added: 1, removed: 1 }, durationMs: 900, expandable: false },
            { id: 'rc2-3', category: 'reasoning', action: 'reflection', status: 'done', label: 'Verified recalc has no #DIV/0!', durationMs: 600, expandable: false },
          ],
        },
      ],
    },
  },
];
