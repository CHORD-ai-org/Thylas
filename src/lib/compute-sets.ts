/**
 * Pure domain model, AI semantic need-matching, fork lineage, and scheduling
 * helpers for Thylas Compute v3 (Compute Sets).
 *
 * Zero app/UI imports so eslint `lib/` purity holds and unit tests run fast.
 */

export type ComputeSetOrigin = 'official' | 'community' | 'custom';

export type ComputeSetTab =
  | 'overview'
  | 'instances'
  | 'architecture'
  | 'devices'
  | 'history';

export type ComputeCadence = '1h' | '4h' | 'daily' | 'manual';

export const COMPUTE_CADENCES: readonly ComputeCadence[] = ['1h', '4h', 'daily', 'manual'];

export const COMPUTE_CADENCE_LABEL: Record<ComputeCadence, string> = {
  '1h': 'Every 1h',
  '4h': 'Every 4h',
  daily: 'Daily',
  manual: 'Manual',
};

export type ComputeNodeRole = 'input' | 'compute' | 'gate' | 'output';

export type ComputeArchNode = {
  id: string;
  code: string;
  label: string;
  role: ComputeNodeRole;
  summary: string;
  runtime: string;
  backendHint: string;
  /** Column index (0..3) and row index (0..2) on the dot-grid canvas. */
  col: number;
  row: number;
  params?: Record<string, string>;
};

export type ComputeArchEdge = {
  id: string;
  from: string;
  to: string;
  label?: string;
};

export type ComputeSetInstanceState =
  | 'running'
  | 'queued'
  | 'paused'
  | 'completed'
  | 'failed'
  | 'cancelled';

export type ComputeSetInstance = {
  id: string;
  setId: string;
  name: string;
  state: ComputeSetInstanceState;
  backendId: string;
  deviceLabel: string;
  startedAt: string;
  duration: string;
  /** Only meaningful while running/completed; absent when telemetry unavailable. */
  progress?: number;
  telemetryNote: string;
  summary: string;
  paramsSummary: string;
  /** Links to an existing Compute v2 Workload when applicable. */
  workloadId?: string;
};

export type ComputeHistoryKind = 'run' | 'fork' | 'edit' | 'device' | 'ai';

export type ComputeHistoryEvent = {
  id: string;
  setId: string;
  kind: ComputeHistoryKind;
  bucket: 'Today' | 'Yesterday' | 'Earlier';
  time: string;
  title: string;
  detail: string;
  targetTab?: ComputeSetTab;
};

export type ComputeAgentBrief = {
  purpose: string;
  statusObservation: string;
  adaptationTips: string[];
  updatedAt: number;
  cadence: ComputeCadence;
};

export type ComputeSet = {
  id: string;
  name: string;
  subtitle: string;
  origin: ComputeSetOrigin;
  author: string;
  version: string;
  tags: string[];
  keywords: string[];
  recommendedBackends: string[];
  defaultBackendId: string;
  boundBackendIds: string[];
  forkedFrom?: { id: string; name: string };
  agentBrief: ComputeAgentBrief;
  nodes: ComputeArchNode[];
  edges: ComputeArchEdge[];
  runsCount: number;
  successRatePct: number;
};

export type SemanticMatch = {
  set: ComputeSet;
  score: number;
  reason: string;
};

/**
 * Lightweight bilingual intent synonym dictionary for client-side semantic
 * demand matching in the Compute home search bar.
 */
const INTENT_GROUPS: ReadonlyArray<{
  label: string;
  terms: readonly string[];
  tagHints: readonly string[];
}> = [
  {
    label: 'GPU training & ablation',
    terms: [
      'train', 'training', 'ablation', 'gpu', 'h100', 'a100', 'multi-gpu', 'slurm', 'sweep',
      '训练', '多卡', '消融', '实验', '微调', '跑模型', '算力',
    ],
    tagHints: ['training', 'gpu', 'ablation', 'experiment', 'slurm', 'ray'],
  },
  {
    label: 'Research & literature synthesis',
    terms: [
      'paper', 'literature', 'review', 'survey', 'citation', 'rag', 'pdf', 'synthesis', 'research',
      '论文', '文献', '综述', '调研', '引文', '检索', '阅读', '总结',
    ],
    tagHints: ['research', 'literature', 'rag', 'synthesis', 'citations'],
  },
  {
    label: 'Low-cost / remote SSH workflow',
    terms: [
      'ssh', 'remote', 'cheap', 'budget', 'local', 'hybrid', 'workstation', 'cost',
      '省钱', '远程', '本地', '混合', '低成本', '服务器', '笔记本',
    ],
    tagHints: ['ssh', 'hybrid', 'local', 'cost-aware', 'remote'],
  },
  {
    label: 'Batch media, OCR & transcription',
    terms: [
      'audio', 'video', 'transcribe', 'whisper', 'ocr', 'batch', 'ingest', 'parse', 'etl',
      '转写', '音频', '视频', '批量', '解析', '入库', '清洗', '预处理',
    ],
    tagHints: ['batch', 'transcription', 'etl', 'ocr', 'ingest', 'media'],
  },
  {
    label: 'Evaluation & safety gating',
    terms: [
      'eval', 'benchmark', 'test', 'score', 'judge', 'regression', 'audit', 'verify', 'qa',
      '评测', '基准', '回归', '审计', '验证', '质检', '对比',
    ],
    tagHints: ['eval', 'benchmark', 'qa', 'audit', 'regression'],
  },
  {
    label: 'Agent & coworker automation',
    terms: [
      'agent', 'coworker', 'automate', 'workflow', 'schedule', 'cron', 'brief', 'digest', 'pipeline',
      '自动化', '工作流', '定时', '简报', '代理', '协作', '编排',
    ],
    tagHints: ['automation', 'workflow', 'agent', 'schedule', 'digest'],
  },
  {
    label: 'CAD, simulation & scientific compute',
    terms: [
      'cad', 'fea', 'cfd', 'sim', 'simulation', 'mesh', 'spice', 'physics', 'science',
      '仿真', '建模', '科学计算', '有限元', '流体', '求解',
    ],
    tagHints: ['simulation', 'scientific', 'compute', 'cad'],
  },
];

export function matchComputeSets(
  sets: readonly ComputeSet[],
  rawQuery: string,
): SemanticMatch[] {
  const query = rawQuery.trim().toLowerCase();
  if (!query) return [];

  const tokens = query.split(/[\s,，;；/]+/).filter(Boolean);
  const activeIntents = INTENT_GROUPS.filter((group) =>
    group.terms.some((term) => query.includes(term)),
  );

  const ranked: SemanticMatch[] = [];

  for (const set of sets) {
    const haystack = [
      set.name,
      set.subtitle,
      set.author,
      ...set.tags,
      ...set.keywords,
      ...set.recommendedBackends,
      set.agentBrief.purpose,
    ]
      .join(' ')
      .toLowerCase();

    let score = 0;
    const matchedReasons: string[] = [];

    for (const token of tokens) {
      if (set.name.toLowerCase().includes(token)) {
        score += 24;
        matchedReasons.push(`name “${token}”`);
      } else if (set.tags.some((t) => t.toLowerCase().includes(token))) {
        score += 18;
        matchedReasons.push(`tag #${token}`);
      } else if (haystack.includes(token)) {
        score += 10;
      }
    }

    for (const intent of activeIntents) {
      const tagHit = set.tags.some((t) =>
        intent.tagHints.some((hint) => t.toLowerCase().includes(hint)),
      );
      const textHit = intent.tagHints.some((hint) => haystack.includes(hint));
      if (tagHit) {
        score += 28;
        matchedReasons.push(intent.label);
      } else if (textHit) {
        score += 14;
        matchedReasons.push(intent.label);
      }
    }

    if (score > 0) {
      const uniqueReasons = Array.from(new Set(matchedReasons)).slice(0, 2);
      ranked.push({
        set,
        score,
        reason:
          uniqueReasons.length > 0
            ? `Matches ${uniqueReasons.join(' · ')}`
            : 'Semantic keyword relevance',
      });
    }
  }

  return ranked.sort((a, b) => b.score - a.score);
}

/** Forks any Official, Community, or Custom Compute Set into a mutable MyBase copy. */
export function buildForkedComputeSet(
  source: ComputeSet,
  id: string,
  now = Date.now(),
  customName?: string,
): ComputeSet {
  return {
    ...source,
    id,
    name: customName?.trim() || `${source.name} (Remix)`,
    origin: 'custom',
    author: 'You',
    version: 'v0.1',
    forkedFrom: { id: source.id, name: source.name },
    boundBackendIds: [...source.boundBackendIds],
    recommendedBackends: [...source.recommendedBackends],
    tags: [...source.tags],
    keywords: [...source.keywords],
    nodes: source.nodes.map((node) => ({
      ...node,
      params: node.params ? { ...node.params } : undefined,
    })),
    edges: source.edges.map((edge) => ({ ...edge })),
    runsCount: 0,
    successRatePct: 100,
    agentBrief: {
      ...source.agentBrief,
      statusObservation: `Forked from ${source.name}. Customize nodes, default devices, or prompts before starting your first instance.`,
      adaptationTips: [...source.agentBrief.adaptationTips],
      updatedAt: now,
    },
  };
}

/** Generates a clean starter Compute Set when creating from scratch or from a search demand. */
export function buildCustomComputeSet(
  id: string,
  name: string,
  subtitle: string,
  defaultBackendId = 'b-local',
  now = Date.now(),
): ComputeSet {
  const cleanName = name.trim() || 'Untitled Compute Set';
  const cleanSub =
    subtitle.trim() || 'Custom composable workflow environment ready for adaptation.';
  return {
    id,
    name: cleanName,
    subtitle: cleanSub,
    origin: 'custom',
    author: 'You',
    version: 'v0.1',
    tags: ['custom', 'workflow'],
    keywords: cleanName.toLowerCase().split(/\s+/).filter(Boolean),
    recommendedBackends: ['local', 'ssh'],
    defaultBackendId,
    boundBackendIds: [defaultBackendId],
    agentBrief: {
      purpose: cleanSub,
      statusObservation: 'Fresh MyBase set created. Bind additional devices or add DAG stages in Architecture.',
      adaptationTips: [
        'Add compute or human-gate stages inside Architecture to shape execution.',
        'Bind a remote SSH or cluster backend in Devices for heavier workloads.',
        'Use the right-hand Agent drawer to draft parameter presets for this workflow.',
      ],
      updatedAt: now,
      cadence: '4h',
    },
    nodes: [
      {
        id: 'n-in',
        code: '01',
        label: 'Inputs',
        role: 'input',
        summary: 'Workspace files, prompts, or bound references.',
        runtime: 'workspace-fs',
        backendHint: 'local',
        col: 0,
        row: 0,
      },
      {
        id: 'n-exec',
        code: '02',
        label: 'Execute',
        role: 'compute',
        summary: 'Primary transformation or model-driven task execution.',
        runtime: 'worker / llm',
        backendHint: defaultBackendId,
        col: 1,
        row: 0,
        params: { retries: '2', timeout: '30m' },
      },
      {
        id: 'n-out',
        code: '03',
        label: 'Artifacts',
        role: 'output',
        summary: 'Structured outputs archived back to the workspace.',
        runtime: 'artifact-store',
        backendHint: 'local',
        col: 2,
        row: 0,
      },
    ],
    edges: [
      { id: 'e-1', from: 'n-in', to: 'n-exec', label: 'context' },
      { id: 'e-2', from: 'n-exec', to: 'n-out', label: 'results' },
    ],
    runsCount: 0,
    successRatePct: 100,
  };
}
