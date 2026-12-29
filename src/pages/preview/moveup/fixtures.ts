import type { CotLocale } from '../../../components/cot/types';
import type { GlyphState } from '../craft/StatusGlyph';

export type WorkLevelId = 'L1' | 'L23' | 'L4' | 'L5';

export type StageSpec = {
  id: string;
  index: string;
  label: Record<CotLocale, string>;
  goal: Record<CotLocale, string>;
  owner: string;
  gate: Record<CotLocale, string>;
  status: GlyphState;
  patchNote?: Record<CotLocale, string>;
  revisedGoal?: Record<CotLocale, string>;
};

export type FilterOptionSpec = {
  id: string;
  label: string;
  meta?: string;
  metaTone?: 'muted' | 'warn' | 'error';
  description: Record<CotLocale, string>;
  selectable: boolean;
};

export type FilterGroupSpec = {
  id: string;
  label: Record<CotLocale, string>;
  options: FilterOptionSpec[];
};

export const LEVEL_SPECS: Array<{
  id: WorkLevelId;
  pill: Record<CotLocale, string>;
  cardTitle: Record<CotLocale, string>;
  cardDesc: Record<CotLocale, string>;
  prompt: Record<CotLocale, string>;
  aggregateLabel: Record<CotLocale, string>;
  contextLabel: Record<CotLocale, string>;
  exampleNote: Record<CotLocale, string>;
}> = [
  {
    id: 'L1',
    pill: { zh: 'Chat · L1', en: 'Chat · L1' },
    cardTitle: { zh: 'L1 · 对话', en: 'L1 · Conversation' },
    cardDesc: {
      zh: '信息本身就是交付物，不修改任何外部对象状态。',
      en: 'Information itself is the deliverable; zero external mutations.',
    },
    prompt: {
      zh: '帮我制定一份 30 天的 Rust 异步编程学习计划。',
      en: 'Draft a 30-day learning plan for async Rust.',
    },
    aggregateLabel: { zh: 'core.thread', en: 'core.thread' },
    contextLabel: { zh: '无写入门禁', en: 'No write gate' },
    exampleNote: {
      zh: '即便内部做了多步拆解，只要不改对象状态，仍停留在 L1，绝不弹升维提示。',
      en: 'Even structured plans stay at L1 — zero noisy upgrade prompts.',
    },
  },
  {
    id: 'L23',
    pill: { zh: 'Action · L2–L3', en: 'Action · L2–L3' },
    cardTitle: { zh: 'L2–L3 · 执行', en: 'L2–L3 · Action' },
    cardDesc: {
      zh: '局部对象变更或多步依赖执行，不构成正式流程验收。',
      en: 'Targeted state edits or multi-step execution without formal stage gates.',
    },
    prompt: {
      zh: '把 budget.xlsx 第 4 列汇总公式改成忽略空白单元格，并验证重算无报错。',
      en: 'Fix the SUM formula in budget.xlsx column D to ignore blanks and verify recalc.',
    },
    aggregateLabel: { zh: 'thread + file', en: 'thread + file' },
    contextLabel: { zh: 'Diff 确认', en: 'Diff confirm' },
    exampleNote: {
      zh: '底层跑 6 步仍属于 L2/L3；替换内部编排可等价交付，因此不升维成 L4。',
      en: 'Six internal steps still close cleanly inside L2/L3 — no L4 Stages needed.',
    },
  },
  {
    id: 'L4',
    pill: { zh: 'Workflow · L4', en: 'Workflow · L4' },
    cardTitle: { zh: 'L4 · 流程', en: 'L4 · Workflow' },
    cardDesc: {
      zh: '阶段验收与交接本身是任务要求，原地挂载 Stages 树。',
      en: 'Phase gates and handoffs are part of the deliverable, anchored as a tree.',
    },
    prompt: {
      zh: '把 TIKI TIKI AI 用户画像拆成长期研发流程，保留阶段文档与验收门禁。',
      en: 'Turn TIKI TIKI AI user profiling into a 6-phase R&D workflow with acceptance gates.',
    },
    aggregateLabel: { zh: 'Aggregate · 3', en: 'Aggregate · 3' },
    contextLabel: { zh: '6 个阶段', en: '6 stages' },
    exampleNote: {
      zh: '点击左侧树节点查看目标与负责人，或触发 CP-3 演示运行态动态修补 Stage 03。',
      en: 'Select any tree node to inspect goals and owners, or trigger a live CP-3 patch.',
    },
  },
  {
    id: 'L5',
    pill: { zh: 'Workspace · L5', en: 'Workspace · L5' },
    cardTitle: { zh: 'L5 · 工作空间', en: 'L5 · Workspace' },
    cardDesc: {
      zh: '目标对象未事先指明，先用级联影响面清单确认再联动更新。',
      en: 'Targets are open-ended; confirm the cascading Impact Map before syncing.',
    },
    prompt: {
      zh: '找出本季度营收下降的原因，并同步更新所有受影响的分析文档与摘要。',
      en: 'Diagnose the revenue drop and sync every affected forecast, memo, and summary.',
    },
    aggregateLabel: { zh: 'Aggregate · 4', en: 'Aggregate · 4' },
    contextLabel: { zh: 'Impact Map', en: 'Impact Map' },
    exampleNote: {
      zh: '通过右侧级联浮层按分类筛选与勾选待改对象；只读与降级连接器默认隔离。',
      en: 'Filter and toggle mutable artifacts in the cascading menu; read-only stays safe.',
    },
  },
];

export const PROFILE_STAGES: StageSpec[] = [
  {
    id: 'st-1',
    index: '01',
    label: { zh: '概念奠基', en: 'Conceptual Foundation' },
    goal: { zh: '明确 Profile 的定义、边界与核心目标', en: 'Define Profile scope, boundaries, and core goals' },
    owner: 'Protocol Reviewer',
    gate: { zh: '人工确认边界定义', en: 'Human sign-off on scope' },
    status: 'done',
  },
  {
    id: 'st-2',
    index: '02',
    label: { zh: '画像建模', en: 'Profile Modeling' },
    goal: { zh: '建立维度体系、数据结构与不确定性标记', en: 'Design dimensions, schema, and uncertainty markers' },
    owner: 'Boundary Scribe',
    gate: { zh: '通过字段一致性检查', en: 'Pass field consistency review' },
    status: 'active',
  },
  {
    id: 'st-3',
    index: '03',
    label: { zh: '画像构建', en: 'Profile Construction' },
    goal: { zh: '从用户输入、历史交互与外部资料抽取 Profile', en: 'Extract signals from user inputs, history & sources' },
    owner: 'Profile Builder',
    gate: { zh: '确认数据源授权范围', en: 'Confirm source grants first' },
    status: 'pending',
    patchNote: {
      zh: 'L5 探索发现历史会话缺少隐私脱敏字段标注。建议在 Stage 03 增补“脱敏边界校验”前置门禁，而非推倒重排六阶段。',
      en: 'L5 discovery found legacy chat logs lack PII redaction markers. Patch Stage 03 with a redaction precondition instead of rebuilding all 6 stages.',
    },
    revisedGoal: {
      zh: '先完成隐私脱敏字段校验，再从用户输入与历史交互抽取 Profile',
      en: 'Verify PII redaction schema first, then extract profile signals from inputs & history',
    },
  },
  {
    id: 'st-4',
    index: '04',
    label: { zh: '演化机制', en: 'Profile Evolution' },
    goal: { zh: '持续更新、纠偏、验证与时间失效管理', en: 'Update, verify, and supersede stale claims' },
    owner: 'Purpose Steward',
    gate: { zh: '验证失效回滚规则', en: 'Verify supersede & rollback' },
    status: 'pending',
  },
  {
    id: 'st-5',
    index: '05',
    label: { zh: 'Agent 集成', en: 'Agent Integration' },
    goal: { zh: '让 Global Agent 按权限读取并改变行为', en: 'Expose governed read access to Global Agent' },
    owner: 'Runtime Owner',
    gate: { zh: '权限交集校验通过', en: '3-way grant check' },
    status: 'pending',
  },
  {
    id: 'st-6',
    index: '06',
    label: { zh: '产品化交付', en: 'Productization' },
    goal: { zh: '提供用户可理解、可检查、可修改的界面体验', en: 'Ship inspectable, editable user-facing profile UI' },
    owner: 'Product Lead',
    gate: { zh: '人类最终验收', en: 'Final human acceptance' },
    status: 'pending',
  },
];

export const IMPACT_FILTER_GROUPS: FilterGroupSpec[] = [
  {
    id: 'conflicts',
    label: { zh: '版本冲突', en: 'Conflicts' },
    options: [
      {
        id: 'imp-board',
        label: 'board-forecast.md',
        meta: 'rev 9',
        metaTone: 'error',
        description: {
          zh: '假设留存率 88%，与最新源表 79% 冲突',
          en: 'Assumes 88% retention vs 79% in v7 source',
        },
        selectable: true,
      },
      {
        id: 'imp-model',
        label: 'retention-curve.csv',
        meta: 'rev 3',
        metaTone: 'warn',
        description: {
          zh: 'Q3 队列基线仍指向旧版本',
          en: 'Q3 cohort baseline still references v4',
        },
        selectable: true,
      },
    ],
  },
  {
    id: 'downstream',
    label: { zh: '下游文档', en: 'Downstream' },
    options: [
      {
        id: 'imp-exec',
        label: 'exec-summary.md',
        meta: 'rev 5',
        description: {
          zh: '引用了 board-forecast.md 的结论段落',
          en: 'Quotes headline metrics from board-forecast.md',
        },
        selectable: true,
      },
      {
        id: 'imp-purpose',
        label: 'Purpose Overview',
        meta: 'v4',
        description: {
          zh: '同步更新当前 Focus 与开放风险',
          en: 'Sync Current Focus and open risk notes',
        },
        selectable: true,
      },
    ],
  },
  {
    id: 'sources',
    label: { zh: '上游源表', en: 'Sources' },
    options: [
      {
        id: 'imp-q3',
        label: 'q3-metrics.csv',
        meta: 'v4 → v7',
        metaTone: 'warn',
        description: {
          zh: '只读参考源表，绝不自动覆盖',
          en: 'Read-only upstream source; never mutated',
        },
        selectable: false,
      },
    ],
  },
  {
    id: 'connectors',
    label: { zh: '外部连接器', en: 'Connectors' },
    options: [
      {
        id: 'imp-gcal',
        label: 'Google Calendar',
        meta: 'degraded',
        metaTone: 'warn',
        description: {
          zh: 'OAuth 已过期，暂无法校验发版延期假设',
          en: 'OAuth expired — cannot verify launch-slip hypothesis',
        },
        selectable: false,
      },
    ],
  },
];
