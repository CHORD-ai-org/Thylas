# Conversational Canvas — 两个 Schema 草案

> Date: 2026-11-27 · Status: 草案 v0 + 纯校验器 v0.1（§6）。数据形状、状态机与不变量见 §1–§3；ChangeSet 的 `prepareChangeSet` / `commitChangeSet` 已实现并测试，未接 store / API / UI。
> 关联：`01-conversation-pipeline.md` §2.3 / §2.7、`03-literature-foundations.md` §4 / §5、`src/lib/mutation.ts`、`src/pages/boards/scene.ts`、`src/lib/chat.ts`。
> 标注：**[现状]** 代码里已有；**[paper]** 来自 `03` 的摘要级论文结论；**[提案]** 本文建议；**[待定]** 需要产品裁定。

## 0. 为什么是两个 schema

这两个对象回答两个不同问题，不能合并：

- **ExplorationBrief** 回答“Agent 现在相信什么、还缺什么、下一步用什么检验、什么证据会改变它”。它是**认知状态**，不是 UI 状态。
- **CanvasChangeSet** 回答“这次到底要改 Canvas 的哪些对象、基于哪个版本、谁批准了什么”。它是**写入事务**，不是聊天消息。

关系只有一条：`ChangeSet.provenance.briefId` 可以指向产生它的 Brief；Brief 本身**没有写入权**。所有 Canvas 写入都必须经过 ChangeSet，这样“探索”与“提交”才不会再次脱节。

---

## 1. ExplorationBrief v0

### 1.1 设计约束

- **[paper] 可审计的信念循环。** HEP 把 hypothesis / test / evidence / belief 做成显式操作；Beyond Accuracy 把探索拆成 belief update、hypothesis discrimination、discriminative experiment design、predictive reasoning。Brief 至少要能表达这四步，而不是一段“我查过了”的摘要。
- **[paper] 探索不是采样。** Sampling Is Not Curiosity 指出 temperature / best-of-N / tree search 不更新 agent 对环境的预测；因此 Brief 必须持久化“当前未知”和“什么证据会改变判断”，不能只留在当前 turn 的上下文里。
- **[paper] 提问要有决策相关性。** Ask2Decide 的核心区分是“会改变最优计划的事实”与“不改变计划的事实”；Ask Less, Ask Better 给出 interruption budget。Brief 里每个 `ask-user` 都必须绑定一个 `Unknown`，并标注它是否改变计划。
- **[paper] 记录无效遍历。** Exploration/Exploitation Errors 提供 policy-agnostic 的“无产出遍历”指标；Brief 要能计数重复测试、无判别力的测试、没有证据支持的假设。
- **[现状] Chat 没有探索类型。** `src/lib/chat.ts` 的 `Block` 只有 text / artifact / evidence / status / source-picker / candidates / proposal / diff / approval；没有地方承载假设、检验与信念。Brief 应作为独立记录，Chat 里只放一个指针块。

### 1.2 类型

```ts
export type ExplorationMode = 'direct' | 'exploratory' | 'deep-work';
export type ExplorationStatus = 'open' | 'converged' | 'parked' | 'abandoned';
export type DecisionRelevance = 'changes-plan' | 'does-not-change-plan' | 'unknown';

export type ExplorationBrief = {
  briefId: string;
  turnId: string;
  createdAt: number;
  updatedAt: number;
  mode: ExplorationMode;
  question: string;
  status: ExplorationStatus;
  unknowns: Unknown[];
  hypotheses: Hypothesis[];
  tests: ExplorationTest[];
  evidence: Evidence[];
  beliefs: Belief[];
  beliefUpdates: BeliefUpdate[];
  budget: ExplorationBudget;
  stop?: StopRecord;
};

export type Unknown = {
  unknownId: string;
  question: string;
  /** 只有 changes-plan 才值得占用一次提问预算。 */
  decisionRelevance: DecisionRelevance;
  resolutionCost: 'low' | 'medium' | 'high';
  status: 'open' | 'resolved' | 'accepted-as-unknown';
  /** evidenceId / testId / 'user'；resolved 时必填。 */
  resolvedBy?: string;
};

export type Hypothesis = {
  hypothesisId: string;
  statement: string;
  parentId?: string;
  status: 'proposed' | 'testing' | 'supported' | 'refuted' | 'inconclusive' | 'parked';
  assumptions: string[];
  /** 至少一条；每条都要有“若真/若假”的可观察差异。 */
  predictions: { ifTrue: string; ifFalse: string }[];
  evidenceRefs: string[];
  testRefs: string[];
  createdAt: number;
  updatedAt: number;
};

export type ExplorationTest = {
  testId: string;
  hypothesisId: string;
  /** ask-user 必须绑定 unknownId。 */
  unknownId?: string;
  kind: 'retrieval' | 'inspect-artifact' | 'ask-user' | 'compute' | 'external';
  action: string;
  expected: { ifTrue: string; ifFalse: string };
  cost: 'low' | 'medium' | 'high';
  status: 'planned' | 'running' | 'done' | 'skipped' | 'failed';
  result?: string;
  evidenceRefs: string[];
};

export type EvidenceSource = {
  kind: 'workspace' | 'file' | 'note' | 'board' | 'web' | 'user' | 'tool';
  id?: string;
  /** 文件路径、页码、block id、URL 等；用于回到原文。 */
  locator?: string;
};

export type Evidence = {
  evidenceId: string;
  source: EvidenceSource;
  excerpt?: string;
  retrievedAt: number;
  stance: 'supports' | 'refutes' | 'neutral';
  strength: 'weak' | 'moderate' | 'strong';
  /** 去重与重放用；不替代 source.locator。 */
  contentHash?: string;
  /** 更正不修改旧证据，追加一条并指向被更正的 evidenceId。 */
  supersedes?: string;
};

export type Belief = {
  beliefId: string;
  proposition: string;
  state: 'unknown' | 'leaning-true' | 'leaning-false' | 'contested' | 'settled';
  /** 0..1，粗粒度；不宣称是校准概率。 */
  confidence?: number;
  basedOn: string[];
  updatedAt: number;
};

export type BeliefUpdate = {
  updateId: string;
  at: number;
  beliefId: string;
  from: Belief['state'];
  to: Belief['state'];
  causedBy: string[];
  magnitude: 'none' | 'small' | 'material';
};

export type ExplorationBudget = {
  maxTests: number;
  maxQuestions: number;
  maxToolCalls: number;
  used: { tests: number; questions: number; toolCalls: number };
};

export type StopRecord = {
  reason:
    | 'decision-relevant-unknowns-resolved'
    | 'no-discriminating-test-left'
    | 'belief-delta-below-threshold'
    | 'budget-exhausted'
    | 'user-stop'
    | 'escalate-to-planning';
  at: number;
  by: 'policy' | 'user';
  note?: string;
};
```

### 1.3 状态机

| 对象 | 允许的迁移 | 触发 |
| --- | --- | --- |
| Brief | `open → converged` | 没有开放的 `changes-plan` unknown，且所有活跃假设都有结论或已 parked |
| Brief | `open → parked` | 用户或策略决定暂不探索，但保留记录 |
| Brief | `parked → open` | 用户重新打开探索 |
| Brief | `open → abandoned` | 用户放弃；终态 |
| Brief | `converged → open` | 新证据带来 `changes-plan` unknown，或用户要求重开 |
| Hypothesis | `proposed → testing` | 排入一个 `ExplorationTest` |
| Hypothesis | `proposed → parked` | 暂不检验，保留假设 |
| Hypothesis | `testing → supported / refuted / inconclusive` | 测试完成且有对应证据 |
| Hypothesis | `testing → parked` | 预算耗尽或优先级下降 |
| Hypothesis | `parked → testing` | 重新排入测试 |
| Hypothesis | `inconclusive → testing` | 新测试或新证据 |
| Hypothesis | `supported / refuted → testing` | 出现新的反向证据或反例 |
| ExplorationTest | `planned → running → done / failed / skipped` | 执行状态 |
| ExplorationTest | `failed → planned` | 重试；计入预算 |
| Unknown | `open → resolved / accepted-as-unknown` | 找到证据，或显式接受未知 |
| Evidence | 只追加，不修改 | 更正通过 `supersedes` 追加新证据 |
| Belief | 只通过 `BeliefUpdate` 更新 | 证据变化；不允许手改 |

计数口径：`used.tests` 只计已离开 `planned` 的测试；`used.questions` 只计实际发出的 `ask-user`；`used.toolCalls` 计外部工具调用，重试也计。

### 1.4 不变量

1. 同一 Brief 内所有 id 唯一；`hypothesisId` / `testId` / `evidenceId` / `beliefId` 不跨类型复用。
2. `Hypothesis.testRefs` 与 `ExplorationTest.hypothesisId` 必须互相一致。
3. `supported` / `refuted` 至少有一条 `done` 的测试，以及至少一条 `stance` 匹配的 evidence；否则只能是 `inconclusive`。
4. `settled` 至少需要一条 `strong` 证据，或两条 `moderate` 且方向一致；`contested` 必须同时有 supports 与 refutes。
5. `converged` 不允许存在开放的 `changes-plan` unknown；除非 `stop.by === 'user'`。
6. `ask-user` 测试必须满足：`unknownId` 存在、`decisionRelevance === 'changes-plan'`、`budget.used.questions < budget.maxQuestions`。
7. 每条 `ask-user` 只问一个决策相关事实；不把多个问题打包成一次“顺便问问”。
8. Evidence 只追加；`supersedes` 只能指向同一 Brief 内更早的 evidence。
9. `BeliefUpdate.from/to` 必须与相邻状态一致；`causedBy` 必须引用存在的 evidence 或 test。
10. `briefId` 不可复用；同一 `turnId` 可以有多个 Brief（例如重开探索），但必须能按 `createdAt` 排序。

### 1.5 与 Canvas / Chat 的映射

**Canvas 卡片 [提案]**

| Brief 对象 | 卡片 eyebrow | 卡片 lines | 默认是否显示 |
| --- | --- | --- | --- |
| Hypothesis | `Hypothesis` | status、next test、prediction 摘要 | 是 |
| Evidence | `Evidence` | source、excerpt、stance / strength | 是，按需折叠 |
| Belief | `Belief` | state、basedOn 数量、last update | 是 |
| Unknown | `Unknown` | question、decision relevance、cost | 是，未解决时置顶 |
| ExplorationTest | `Test` | kind、status、expected | 否；Deep Work 模式才升为卡片 |

**typed edge [提案]**

- `tests`: test → hypothesis（方向固定为“检验者 → 被检验者”）。
- `supports` / `refutes`: evidence → hypothesis。
- `updates`: evidence → belief。
- `raises`: unknown → hypothesis（这个未知让该假设值得检验）。
- `depends-on`: hypothesis → hypothesis。

边只允许这些 label；自由文本放在卡片 `lines` 里，不放在边上。

**Chat 指针块 [提案]**

```ts
| {
    kind: 'exploration';
    briefId: string;
    title: string;
    status: ExplorationStatus;
    counts: { hypotheses: number; tests: number; evidence: number; openUnknowns: number };
    summary: string;
  }
```

这个块**不是** Brief 本体，只是摘要与入口；完整 Brief 存在独立 store，避免把可变状态塞进 Chat 历史。`src/lib/chat.ts` 的 `isBlock` 需要新增分支才能接受它；本轮不改。

### 1.6 最小示例

```json
{
  "briefId": "eb_01",
  "turnId": "msg_01",
  "createdAt": 1764230400000,
  "updatedAt": 1764230460000,
  "mode": "exploratory",
  "question": "Should the Canvas show every intermediate exploration node?",
  "status": "open",
  "unknowns": [
    {
      "unknownId": "u1",
      "question": "Do provisional nodes reduce review quality?",
      "decisionRelevance": "changes-plan",
      "resolutionCost": "medium",
      "status": "open"
    }
  ],
  "hypotheses": [
    {
      "hypothesisId": "h1",
      "statement": "A provisional summary beats animating every intermediate node.",
      "status": "testing",
      "assumptions": ["users can ignore provisional nodes"],
      "predictions": [
        {
          "ifTrue": "review time stays flat while comprehension holds",
          "ifFalse": "review time rises or comprehension falls"
        }
      ],
      "evidenceRefs": ["e1"],
      "testRefs": ["t1"],
      "createdAt": 1764230400000,
      "updatedAt": 1764230460000
    }
  ],
  "tests": [
    {
      "testId": "t1",
      "hypothesisId": "h1",
      "kind": "inspect-artifact",
      "action": "Compare two Canvas replays: all nodes vs provisional-only summary.",
      "expected": {
        "ifTrue": "no increase in time-to-decision",
        "ifFalse": "time-to-decision increases"
      },
      "cost": "medium",
      "status": "planned",
      "evidenceRefs": []
    }
  ],
  "evidence": [
    {
      "evidenceId": "e1",
      "source": {
        "kind": "file",
        "id": "docs/research/conversational-canvas/03-literature-foundations.md",
        "locator": "§3.7"
      },
      "excerpt": "Small multiples were faster overall; animation helped only on added-node/edge tasks.",
      "retrievedAt": 1764230420000,
      "stance": "supports",
      "strength": "moderate",
      "contentHash": "sha256:placeholder"
    }
  ],
  "beliefs": [
    {
      "beliefId": "b1",
      "proposition": "Use static / small multiples for comparison; reserve animation for change perception.",
      "state": "leaning-true",
      "confidence": 0.7,
      "basedOn": ["e1"],
      "updatedAt": 1764230460000
    }
  ],
  "beliefUpdates": [
    {
      "updateId": "bu1",
      "at": 1764230460000,
      "beliefId": "b1",
      "from": "unknown",
      "to": "leaning-true",
      "causedBy": ["e1"],
      "magnitude": "small"
    }
  ],
  "budget": {
    "maxTests": 4,
    "maxQuestions": 2,
    "maxToolCalls": 8,
    "used": { "tests": 0, "questions": 0, "toolCalls": 1 }
  }
}
```

哈希是占位符，不是实际摘要。

### 1.7 待定

- **[待定] Brief 的生命周期。** 每条 assistant message 一个 Brief，还是一个 conversation thread 一个 Brief？本文倾向“每次需要探索的 turn 一个”，重开时新建并保留旧 Brief。
- **[待定] `confidence` 是否值得保留。** 如果模型给的 0.7 没有校准意义，不如只用五档 state；本文保留字段但标注“粗粒度”。
- **[待定] Hypothesis / Evidence 是否默认上 Canvas。** 这直接对应 Q2：持续输出中间结果，还是按需展开。
- **[待定] `parked` 与 `abandoned` 的 UI 区别。** 前者可恢复，后者只归档；产品上是否都需要。

---

## 2. CanvasChangeSet v0

### 2.1 设计约束

- **[现状] `MutationIntent` 已经是单操作记录。** 字段是 `intentId / actor / op / target? / before? / after / provenance / risk / requiresApproval / status / committedAt? / historyRef?`（`src/lib/mutation.ts:19-33`）。它明确编码“执行权 ≠ 提交权”：Agent 默认没有 commit authority（`canCommit`，`src/lib/mutation.ts:50-54`）。
- **[现状] BoardScene 是 v2。** 对象是 `sections / cards / edges`；`SceneCard` 有 `sectionId / x / y / w / h / title / eyebrow / lines / color / folded? / ref? / live?`，`SceneEdge` 有 `from / to / fromSide / toSide / shape / direction / label? / bend?`（`src/pages/boards/scene.ts:51-88`）。没有 `revision`，也没有 scene hash。
- **[现状] 历史是快照。** `src/pages/boards/history.ts` 保存 `BoardScene` 快照，撤销是恢复快照，不是逆操作；所以 ChangeSet 不需要发明“逆操作”，只需要在 apply 前 push 一个快照。
- **[paper] SAGE 的同构流程。** 图表示 → 结构化 edit intent → 图操作 → 验证/修复 → 版本化 artifact；LLM 只产出 intent/operations，系统负责应用与版本化。
- **[paper] Loopjacking 的绑定要求。** 审批必须绑定到“人类当时看到的那份内容”；apply 时要重新比较同一份 canonical payload，而不是相信审批时的可变状态。
- **[paper] ArguShield 的三态。** release / defer / withhold；对应低风险直接放行、需要确认、越权拒绝。它不是二值 approve/reject。
- **[现状] Chat 的 `proposal` 块不够。** `src/lib/chat.ts:41-48` 只有 `title / summary / target / risk / status`，缺 `intentId / before / after / provenance / baseVersion / approvalHash`；不能作为 ChangeSet 的审计记录。

### 2.2 类型

复用现有类型，不复制：

```ts
import type { Actor, MutationIntent, MutationOp, MutationRisk } from '@/lib/mutation';
import type { SceneCard, SceneEdge, SceneSection } from '@/pages/boards/scene';
```

项目使用 `@/* → src/*` 别名（`tsconfig.json`）。

```ts
export type ChangeSetStatus =
  | 'draft'
  | 'validated'
  | 'awaiting-approval'
  | 'approved'
  | 'applied'
  | 'rejected'
  | 'stale'
  | 'withheld'
  | 'undone';

export type ApprovalMode = 'release' | 'defer' | 'withhold';

export type CanvasChangeSet = {
  changeSetId: string;
  boardId: string;
  createdAt: number;
  actor: Actor;
  /** 乐观并发：apply 前必须同时匹配 revision 与 sceneHash。 */
  base: {
    schemaVersion: 2;
    revision: number;
    sceneHash: string;
  };
  ops: CanvasOp[];
  /** materialize 后与 ops 一一对应；apply 前必须已填充。 */
  intentIds?: string[];
  provenance: {
    sources: string[];
    evidence: string[];
    reasoning?: string;
    briefId?: string;
  };
  risk: MutationRisk;
  approval: {
    mode: ApprovalMode;
    required: boolean;
    approvedBy?: Actor;
    approvedAt?: number;
    /** 绑定 canonical payload；apply 时重新计算并比较。 */
    approvalHash?: string;
  };
  validation: {
    ok: boolean;
    errors: ValidationError[];
    nextSceneHash?: string;
  };
  status: ChangeSetStatus;
  appliedAt?: number;
  undoneAt?: number;
  /** 指向 apply 前的 BoardScene 快照；撤销靠它，不靠逆操作。 */
  historyRef?: string;
};

export type CardPatch = Partial<
  Pick<SceneCard, 'title' | 'eyebrow' | 'lines' | 'color' | 'folded' | 'ref'>
>;
export type SectionPatch = Partial<Pick<SceneSection, 'title' | 'color' | 'collapsed'>>;
export type EdgePatch = Partial<
  Pick<SceneEdge, 'from' | 'to' | 'fromSide' | 'toSide' | 'shape' | 'direction' | 'label' | 'bend'>
>;

export type CanvasOp =
  | { opId: string; kind: 'create-card'; card: SceneCard }
  | { opId: string; kind: 'update-card'; cardId: string; patch: CardPatch; expectedHash?: string }
  | { opId: string; kind: 'move-card'; cardId: string; x: number; y: number; sectionId: string; expectedHash?: string }
  | { opId: string; kind: 'resize-card'; cardId: string; w: number; h: number; expectedHash?: string }
  | { opId: string; kind: 'archive-card'; cardId: string; archiveSectionId: string; expectedHash?: string }
  | { opId: string; kind: 'delete-card'; cardId: string; expectedHash?: string }
  | { opId: string; kind: 'create-section'; section: SceneSection }
  | { opId: string; kind: 'update-section'; sectionId: string; patch: SectionPatch; expectedHash?: string }
  | {
      opId: string;
      kind: 'delete-section';
      sectionId: string;
      expectedHash?: string;
      cardPolicy: 'reject-if-nonempty';
    }
  | {
      opId: string;
      kind: 'delete-section';
      sectionId: string;
      expectedHash?: string;
      cardPolicy: 'move-to';
      moveToSectionId: string;
    }
  | { opId: string; kind: 'create-edge'; edge: SceneEdge }
  | { opId: string; kind: 'update-edge'; edgeId: string; patch: EdgePatch; expectedHash?: string }
  | { opId: string; kind: 'delete-edge'; edgeId: string; expectedHash?: string };

export type ValidationError = {
  code:
    | 'invalid-shape'
    | 'duplicate-id'
    | 'unknown-target'
    | 'target-changed'
    | 'stale-base'
    | 'invalid-patch'
    | 'dangling-edge'
    | 'section-mismatch'
    | 'invalid-geometry'
    | 'risk-escalation'
    | 'approval-mismatch'
    | 'cross-board'
    | 'unauthorized'
    | 'no-op';
  opId?: string;
  message: string;
};
```

`archive-card` 在 v0 的语义是“移动到 archive section 并 `folded: true`”；`BoardScene` 还没有 `archived` 字段，所以这是可逆的显示层归档，不是永久删除。**[待定]** 如果 archive 要成为一等状态，需要给 `SceneCard` 加字段，不能继续借用 `folded`。

### 2.3 Op → MutationOp 映射

| Canvas op | `MutationOp` | 基线风险（`riskOf`） | 说明 |
| --- | --- | --- | --- |
| `create-card` | `create` | medium | 新卡必须有稳定 id |
| `update-card` | `update` | medium | 只改内容字段，不改几何 |
| `move-card` | `organize` | low | 换 section 时目标必须存在 |
| `resize-card` | `update` | medium | `h = 0` 表示内容自适应 |
| `archive-card` | `archive` | low | v0 = 移到 archive section + folded |
| `delete-card` | `delete` | high | 永不低风险 |
| `create-section` | `create` | medium | |
| `update-section` | `update` | medium | |
| `delete-section` | `delete` | high | 非空 section 默认拒绝 |
| `create-edge` | `relate` | low | 端点必须存在 |
| `update-edge` | `relate` | low | |
| `delete-edge` | `delete` | high | 若产品认为边删除低风险，需要改 `riskOf` 或加 target-specific override |

`changeSet.risk = max(riskOf(op), targetEscalation)`；`requiresApproval(risk)` 沿用 `src/lib/mutation.ts:46-48` 的规则：只有 low 不要求审批。

### 2.4 审批三态

| mode | 何时 | 行为 |
| --- | --- | --- |
| `release` | 全部 op 为 low risk、可撤销、同一 board、验证通过 | 直接 apply；依靠快照撤销，不弹审批 |
| `defer` | 任一 op 为 medium / high | 停在 `awaiting-approval`；展示 canonical diff；用户批准后才 apply |
| `withhold` | 跨 board、删除非空 section 且没有 `move-to`、`expectedHash` 不匹配、验证失败、actor 越权 | 不写入；状态 `withheld`；给出原因与“重新提案”入口 |

注意：`withhold` 不是用户拒绝。用户拒绝是 `status = 'rejected'`；`withhold` 是系统在用户看到之前就拒绝。两者要分开统计，否则会把“策略拦截”误当成“用户不同意”。

**审批绑定**

- `approvalHash = sha256(canonicalJson({ changeSetId, boardId, base, ops, provenance, risk, nextSceneHash }))`。
- 只有 `validation.ok === true` 且 `nextSceneHash` 存在时才生成/校验 `approvalHash`；否则停在 `validated` / `withheld`。
- 用户批准时记录 `approvedBy / approvedAt / approvalHash`。
- apply 时重新计算 `approvalHash`，并与 `approval.approvalHash` 比较；不一致 → `approval-mismatch`，不写入。
- `approvedBy` 必须满足 `canCommit(actor, granted)`；默认只有 `user` 或显式 grant 能提交（`src/lib/mutation.ts:50-54`）。

### 2.5 应用算法

```
1. parseChangeSet        // 形状、id 唯一、ops 非空；若已提供 intentIds，数量与 ops 一致
2. checkBase             // boardId + schemaVersion + revision + sceneHash
3. materializeIntents    // 每个 op 派生一个 MutationIntent；validateIntent 全部通过
4. validateOps           // target 存在、patch 合法、expectedHash 匹配
5. planNextScene         // 在 clone 上按顺序 apply；不触碰 current scene
6. checkInvariants       // section/card/edge 引用、id 唯一、几何合法
7. classifyApproval      // release / defer / withhold
8. if defer              // 存 awaiting-approval + canonical diff；不写入
9. if release            // push history snapshot；写入 next scene；标记 applied
10. if withhold          // 状态 withheld；不写入
11. on user approve      // 重新 checkBase + approvalHash；再走 9
12. on stale             // 状态 stale；不部分应用；要求重新生成
13. on undo              // 用 historyRef 恢复快照；状态 undone
```

关键点：

- **没有部分应用。** 任一 op 失败，整个 ChangeSet 不写入；不能出现“前三个卡片改了，第四个失败”。
- **stale 不是错误重试。** Canvas 已被用户改动时，旧 ChangeSet 的 `before/after` 可能仍然“看起来对”，但语义已变；必须重新生成，而不是强行 apply。
- **undo 用快照。** `historyRef` 指向 apply 前的 `BoardScene`；不要为每种 op 手写逆操作（现有 history 已经明确选择快照，`src/pages/boards/history.ts:1-28`）。
- **apply 后重新计算 `nextSceneHash`**，作为下一次 ChangeSet 的 `base.sceneHash`。

### 2.6 不变量与错误码

1. `changeSetId` 唯一；`opId` 在 ChangeSet 内唯一；materialize 后 `intentIds` 与 `ops` 等长且顺序一致。
2. `create-*` 的 id 不能与现有对象重复；`update-* / move-* / resize-* / archive-* / delete-*` 的 target 必须存在。
3. 每张卡的 `sectionId` 必须存在；每条边的 `from/to` 必须在应用该 op 时已存在且都是 card。
4. `delete-section` 非空时只允许 `cardPolicy = 'move-to'`，且 `moveToSectionId` 存在；v0 不做级联删除。
5. `move-card` 的 `sectionId` 必须存在；不允许跨 board。
6. 所有卡 `w >= CARD_MIN_W`，`h = 0` 或 `h >= CARD_MIN_H`（`h = 0` 表示内容自适应）；section `w >= SECTION_MIN_W`、`h >= SECTION_MIN_H`。几何必须是有限数；v0 不强制 2400×1600 场景边界（现有 `readScene` 也不强制）。
7. patch 只能改允许的字段；位置/尺寸走 `move-card` / `resize-card`，不能在 `update-card` 里偷改。
8. 空 `ops`、或所有 op 都不产生实际变化 → `no-op`。
9. 任一 `expectedHash` 与当前对象快照不一致 → `target-changed`；不自动覆盖。
10. `base.sceneHash` 与当前 board 不一致 → `stale-base`；不进入 apply。
11. 审批 hash 不一致 → `approval-mismatch`；不写入。
12. 所有写入必须走 `commitChangeSet`；Agent 不能直接调用 board store。
13. op 按数组顺序应用，validator 不自动重排：创建顺序为 section → card → edge；删除顺序为 edge → card → section。

### 2.7 与 Chat Block 的接线

现有 `proposal` 块不足以承载审计信息。建议新增一个 **指针块**，而不是把完整 ChangeSet 塞进 Chat：

```ts
| {
    kind: 'change-set';
    changeSetId: string;
    title: string;
    summary: string;
    boardId: string;
    baseRevision: number;
    risk: MutationRisk;
    approval: ApprovalMode;
    status: ChangeSetStatus;
    diff: { create: number; update: number; move: number; remove: number; relate: number };
  }
```

- Chat 只存 `changeSetId`、diff 计数、风险与状态；完整 payload 存在 ChangeSet store，按 id 取。
- 这样 Chat 历史不会因为 Canvas 变化而变成第二份可变状态；也避免 `before/after` 在消息里被截断。
- `src/lib/chat.ts` 的 `isBlock` 需要新增分支；`proposal` 可以保留给非 Canvas 的提案，但 Canvas 写入不应再用它。
- 审批 UI 展示的是 canonical diff：`+ card`、`~ card`、`→ edge`、`- card`，加上 `baseRevision` 与 `approvalHash` 的短哈希；用户批准后，apply 时再次校验，防止 Loopjacking 式替换。

### 2.8 最小示例

```json
{
  "changeSetId": "cs_01",
  "boardId": "board_demo",
  "createdAt": 1764230500000,
  "actor": { "kind": "agent", "id": "orchestrator" },
  "base": {
    "schemaVersion": 2,
    "revision": 7,
    "sceneHash": "sha256:placeholder-base"
  },
  "ops": [
    {
      "opId": "op1",
      "kind": "create-card",
      "card": {
        "id": "card_h1",
        "sectionId": "sec_exploration",
        "x": 120,
        "y": 80,
        "w": 264,
        "h": 0,
        "title": "Provisional summary beats full animation",
        "eyebrow": "Hypothesis",
        "lines": ["status: testing", "next: replay comparison"],
        "color": "amber"
      }
    },
    {
      "opId": "op2",
      "kind": "create-card",
      "card": {
        "id": "card_e1",
        "sectionId": "sec_exploration",
        "x": 520,
        "y": 80,
        "w": 264,
        "h": 0,
        "title": "Small multiples vs animation",
        "eyebrow": "Evidence",
        "lines": ["small multiples faster overall", "animation helps on added nodes/edges"],
        "color": "sage",
        "ref": "03 §3.7"
      }
    },
    {
      "opId": "op3",
      "kind": "create-edge",
      "edge": {
        "id": "edge_e1_h1",
        "from": "card_e1",
        "to": "card_h1",
        "fromSide": "r",
        "toSide": "l",
        "shape": "curve",
        "direction": "one",
        "label": "supports"
      }
    }
  ],
  "intentIds": ["cs_01:op1", "cs_01:op2", "cs_01:op3"],
  "provenance": {
    "sources": ["brief:eb_01"],
    "evidence": ["e1"],
    "reasoning": "Add the hypothesis and its supporting evidence to the exploration section.",
    "briefId": "eb_01"
  },
  "risk": "medium",
  "approval": {
    "mode": "defer",
    "required": true
  },
  "validation": {
    "ok": true,
    "errors": [],
    "nextSceneHash": "sha256:placeholder-next"
  },
  "status": "awaiting-approval"
}
```

哈希是占位符。这个例子只创建两张卡和一条边；真实 ChangeSet 可以包含多 op，但必须保持“全有或全无”。

### 2.9 待定

- **[待定] `revision` 放在哪里。** 是给 `BoardScene` 加 `revision`，还是在 sidecar 里维护？本文倾向 sidecar，避免每次保存都改 scene 形状；但 `base.sceneHash` 无论如何都需要。
- **[待定] `create-card` 的风险。** `riskOf('create')` 目前是 medium，意味着新卡也要审批；如果 Provisional 节点应自动出现，需要把“provisional create”定义为 low risk 的可逆操作，而不是改全局 `riskOf`。
- **[待定] 是否允许一个 ChangeSet 跨 section / board。** v0 只允许同一 board；跨 board 需要单独的权限与事务模型。
- **[待定] `archive` 是否一等状态。** 目前用 `archiveSectionId + folded` 模拟；如果 archive 要参与搜索/过滤/保留策略，需要给 `SceneCard` 加 `archivedAt`。
- **[待定] 边删除的风险。** `riskOf('delete')` 目前一律 high；如果产品认为删一条边是低风险可逆操作，需要 target-specific override，而不是偷偷改 `riskOf`。
- **[待定] 多人并发。** v0 只做 stale 检测，不做合并；两个用户同时改同一 board 时，后提交者会 stale，需要重新生成。
- **[待定] ChangeSet 存哪里。** 当前 board store 是 localStorage（`src/pages/boards/store.ts`）；ChangeSet 需要服务端或至少同级的持久化，否则审批记录会随浏览器丢失。

---

## 3. 两个 schema 的关系

```
用户消息
  → ExplorationBrief（认知状态：假设、检验、证据、信念、未知）
  → 如果探索产生 Canvas 结构变更
  → CanvasChangeSet（写入事务：ops、base、risk、approval）
  → apply（验证、快照、写入、historyRef）
  → Canvas
```

- Brief 可以产生 0 个或多个 ChangeSet；例如先加 Hypothesis/Evidence 节点，再单独整理布局。
- ChangeSet 可以没有 Brief（Direct 模式），此时 `provenance.briefId` 省略，但 `sources/evidence` 仍必填。
- Brief 的 Evidence 与 ChangeSet 的 `provenance.evidence` 使用同一套 `evidenceId`；不要在两处各存一份不同内容。
- **Brief 不写入。** 即使 Brief 已经 `converged`，Canvas 也不会自动变化；必须经过 ChangeSet 的 validation + approval。

---

## 4. 需要改代码的地方（不在本轮）

| 位置 | 需要什么 | 为什么 |
| --- | --- | --- |
| `src/lib/mutation.ts` | 可选 `changeSetId?: string`；`commitChangeSet` 事务包装 | 把单 op intent 分组到一个 batch |
| `src/pages/boards/scene.ts` | `revision` 或 sidecar；`sceneHash` canonicalization | 乐观并发与审批绑定 |
| `src/pages/boards/store.ts` | 持久化 ChangeSet / approval / historyRef | 当前只有 scene，没有审批记录 |
| `src/lib/chat.ts` | `change-set` block + `isBlock` 分支 | Chat 只放指针，不放完整 payload |
| 新文件 | `src/pages/boards/exploration.ts`（Brief 类型 + 不变量 + 状态机） | 与 `mutation.ts` 一样保持纯类型/规则 |
| 新文件 | `src/pages/boards/change-set.ts`（op 校验、hash、apply） | 纯函数，先测试再接 UI；放在 `boards/` 而不是 `lib/`，因为 `eslint.config.js` 禁止 `lib/` 导入 app |
| 新文件 | `src/lib/hash.ts`（canonical JSON + SHA-256） | 同步、无依赖，浏览器与 Node 都能跑；`crypto.subtle` 需要 secure context |
| 测试 | stale base、target hash、approval hash、原子 apply、undo、no-op | 这些是安全边界，不能只靠手测 |

`change-set.ts` 与 `hash.ts` 已实现（§6）；其余未动。

---

## 5. 最小落地顺序（建议）

1. **先做 Brief 的类型与不变量**，不接 Canvas；用 `03` §5 的 E1–E6 做 replay fixture，确认它能表达“哪一步坏了”。
2. **再做 ChangeSet 的纯校验器**：输入 current scene + ChangeSet，输出 `nextScene | errors`；先不接 store，不接 UI。（已完成，见 §6）
3. **接一个只读 diff UI**：显示 canonical diff、baseRevision、risk、approvalHash；先让用户看懂，再谈自动 apply。
4. **最后接 commit**：快照 + 写入 + `historyRef`；审批只走 `defer` 路径，`release` 先只用于 `move-card` / `create-edge` 这类低风险操作。
5. **`withhold` 与 `stale` 先于 happy path 测试**；这两个分支决定系统是否可信。

---

## 6. 落地记录：ChangeSet 纯校验器（v0.1）

> Date: 2026-12-07 · Status: 已实现纯函数与测试。未接 store / UI，未提交。
> 位置：`src/lib/hash.ts`、`src/pages/boards/change-set.ts`，测试同名 `.test.ts`。

**已实现**

- `canonicalJson` / `sha256Hex` / `hashOf`：同步、无依赖。不用 `crypto.subtle`，因为它要求 secure context，而局域网地址上的 board 不满足。
- `sceneHash`（排除 `updated`）、`cardHash` / `sectionHash` / `edgeHash`、`approvalHashOf`。
- `prepareChangeSet(state, changeSet)`：执行 §2.5 的 1–7 步，返回 `{ prepared }` 或 `{ status: 'stale' | 'withheld', errors }`，不写入。
- `commitChangeSet({ prepared, state, by, approvedHash, history, ... })`：重验 base、`sceneHash(prepared.nextScene)` 与 `approvalHash`，再 `pushHistory` 并返回 `scene`；任一步失败都不返回 scene。
- 每个 op 派生一个 `MutationIntent`（`<changeSetId>:<opId>`），并用现有 `validateIntent` 复核。
- 风险取 batch 最大值；全 low 为 `release`，否则 `defer`。`changeSet.risk` 与 `approval.mode` 由 `prepareChangeSet` 计算，生产者传入的值会被覆盖。

**测试覆盖**：stale base、`updated` 不参与哈希、target-changed、原子 apply、op 顺序、no-op、跨 board、非空 section 删除、dangling edge、几何、审批绑定、篡改 prepared、commit 时 stale、undo 快照还原。

**实现时新增的两个错误码**（已补入 §2.2）：

- `cross-board`：`boardId !== scene.id`。
- `unauthorized`：`canCommit` 失败。

**一个需要你裁定的张力**：`release` 仍然要求提交者是 `user` 或显式 grant（`canCommit`），所以 Agent 不能自己提交，即使全部 low risk。这与 §2.4「release 直接 apply」并不冲突，但意味着 UI 自动应用时必须以用户身份提交。若希望 Agent 能直接落地 low-risk 批次，需要把“提交权”和“审批权”拆开，而不是放宽 `canCommit`。

**本轮未解决**（仍是 §2.9 的待定项）：

- `revision` 存哪里。校验器只接受 `SceneState = { scene, revision }`，不定义持久化。
- `create-card` 的风险。`release` 仍不覆盖新卡，Provisional 节点要自动出现需单独定义风险。
- `archive` 是否一等状态。
- ChangeSet 持久化。`historyRef` 由调用方传入，`commitChangeSet` 只负责 push 快照。

**已知边界**：失败时返回该批次所有 op 的错误，可能出现级联（op1 失败后，依赖它的 op2 也会报 `unknown-target`）。这是 diff UI 需要的信息，但不是最短解释。

---

**事实声明**：§1–§3 是 schema 草案；§6 对应已落地的纯函数实现（`src/lib/hash.ts`、`src/pages/boards/change-set.ts`，26 个测试通过）。`00` 未改，未接 store / API / UI，未提交。`[待定]` 项仍需创始人裁定。
