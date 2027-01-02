# Thylas Artifact System — 架构设计方案、MVP 技术路径与执行计划（v1.0）

**Date:** 2027-01-02  
**Status:** `[P]` Unified System Design & Concrete Execution Plan *(完整涵盖：Vision 与第一性原理 · Line 1 组件化架构与 7 步全链路 · 零依赖 TS 共享契约 · MVP 技术路径与硬裁剪 · Wave A1→A5 文件级执行方案与验收门禁)*  
**Dependencies & Charter:** [06-artifact-taxonomy.md](06-artifact-taxonomy.md) · [02-component-spec.md](02-component-spec.md) · [03-bus-spec.md](03-bus-spec.md) · [04-aggregate-spec.md](04-aggregate-spec.md) · [docs/product/artifacts/](../../product/artifacts/README.md) · [New Era Hub](../README.md)

---

## Part I · Vision 与第一性原理

### 1. 核心命题：对话会结束，Artifact 才是 Thylas 的复利资本

普通 AI 工具把智能体工作的成果埋在几百条线性聊天气泡或孤立文件里——会话关闭，心智与证据链随之蒸发。Thylas 的核心判断是：**Conversation 只是入口，Work 是过程，Artifact 才是跨周期、跨线程、人机共享的可复利工作资产**。

严格守住四条定位红线（承接 [DEFINITION.md](../../product/artifacts/DEFINITION.md) 与 [GOVERNANCE.md](../../product/artifacts/GOVERNANCE.md)）：
1. **独立实体，非聊天附件**：Artifact 拥有永不改变的 `id`、独立于任何 Thread 与文件的生命周期；重命名文件或归档对话绝不破坏 Artifact 身份。
2. **四维正交建模，拒绝单选死分类**：采用 [06-artifact-taxonomy.md](06-artifact-taxonomy.md) 的四维正交 Taxonomy（`8 语义类多标签 × 6 能力分面 × 来源与认识论姿态 × 6 生命态与 8 有向关系边`），外加按需挂接的用户自定义语义对象（USOS）。
3. **可信来自透明维度，而非黑盒分数**：拒绝虚幻的单一“置信度百分比”，用七维度（`Provenance / Authorship / Evidence / Validation / Scope / Currency / Authority`）把不确定性与过时风险直接摊在读者眼前；每条版本严格署名 `authored by X · applied by Y · under authority Z`。
4. **去特权化与防污染隔离**：Artifact 系统不是凌驾于 Coworker 之上的特权黑盒，而是构建在刚交付的 **Line 1（Component–Bus–Aggregate）** 之上的标准组件集合体；**提取器与 Agent 物理上只能 `propose` 进入隔离队列，绝不能静默覆写 `ACCEPTED` 权威资产**。

### 2. 终局体验飞轮（Artifact 如何串起整个 Thylas）

```text
[Thread 对话 / Files / Notes / 外部源] ──(带 revision+contentHash 快照)──▶ [Purpose 权重过滤]
                                                                                  │
[跨 Thread 复用 · 可执行 Run · 监控员 ifNoneMatch 新鲜度巡检]                       ▼
       ▲                                                              [双轨提取 + 逐字节引文核验]
       │                                                                          │
[Quemira 网格/星空图谱 · Work Thread Artifacts 槽位] ◀── [原子入库 + 关系入图] ◀── [查重/冲突检出 + 分级审定]
```

- **与 `Purpose Space` 双向协同**：提取前读取 `Purpose Space` 权重（只提炼对项目真正重要的内容，过滤废话）；提交后的关键 `decisional / empirical` Artifact 反过来作为证据支撑 `Purpose Space` 演进；
- **与 `core.note` 共存边界**：`core.note` 保持轻快、零负担的自由随手记定位；`core.artifact-store` 是受版本、关系与治理约束的权威资产库，任意 Note 可一键通过提取或直接晋升（Promote）转化为 Artifact；
- **与默认 4 位 Coworker 的清晰分工**：
  - **研究员**：选源、提取带逐字节证据锚点的候选并标明 `explicit` vs `inferred`；
  - **秘书**：结合 `Purpose Space` 做 Materiality 过滤去噪并送入 `inbox`；
  - **监控员**：执行逐字节引文核验、查重/冲突检出（`CONTRADICTS`）以及周期性 `ifNoneMatch` 新鲜度巡检；
  - **构建师 / 人类**：审定通过后执行原子化入库与关系建边，并在后续任务中复用或运行可执行资产。

---

## Part II · 完整系统架构（落进 Line 1）

### 2.1 三原子 Component + 一集合体拓扑

```mermaid
flowchart TB
  subgraph Actors["Callers (Human UI · 4 Default Coworkers)"]
    H["Human / ExtractPanel / Artifacts Page"]
    CW["秘书 · 研究员 · 构建师 · 监控员"]
  end

  BUS["Thylas Bus · Kernel Ring 0 (已交付 W3)\nAuthZ · 4-Mode Governance · UndoLedger · AuditLog · Events"]

  subgraph AGG["Aggregate: agg.artifact-pipeline"]
    direction LR
    EXT["Component 1\ncore.artifact-extractor\n(Stateless · 双轨提取 · 零写权)"]
    INB["Component 2\ncore.artifact-inbox\n(Stateful · 候选隔离 · 查重/冲突/核验)"]
    STR["Component 3\ncore.artifact-store\n(Stateful · strong rev · 版本/状态/关系图)"]
    PUR["[Optional Ref]\ncore.purpose-doc\n(权重过滤只读参考)"]
  end

  EXT -.stage_candidates.-> INB
  INB -.commit_candidate Facade.-> STR
  PUR -.materiality framing.-> EXT

  H & CW <--> BUS
  BUS <--> AGG
```

### 2.2 三个核心 Component 规范（严格遵循 `02-component-spec.md` 五原语）

#### Component 1 · `core.artifact-extractor`（Stateless · Native · Headless）
- **职责**：消费来自 `bus.snapshot()` 的确定性源切片（绝不直接扫库），结合可选 `Purpose` 权重，产出结构化 `ArtifactCandidate[]`；
- **双轨引擎**：
  - `deterministic`（确定性规则轨）：离线、零延迟、零幻觉，抽取明确结构块（标题章节、定义句、代码块、Markdown 指标表、决策清单）；
  - `llm`（模型语义轨）：调用 `server/ai/` 统一模型网关，按四维 Taxonomy + Purpose 权重输出严格 JSON Schema 候选；未配置模型 Key 时自动诚实降级为 `deterministic`（返回值明确标注 `extractorMode`）。
- **Command Library**（物理零写权）：
  | Command | Mode | EffectProfile（`mut · rev · idem · cost`） | 说明 |
  | --- | --- | --- | --- |
  | `extractor.extract_candidates` | `read` | `none · reversible · inherent · low/medium` | 输入 `sources[]`（含 `componentId / revision / contentHash / body`）+ 可选 `purposeSummary` + `mode`，返回候选列表 |
  | `extractor.verify_evidence` | `read` | `none · reversible · inherent · free` | 程序化逐字节回查每条 `EvidenceSpan.span` 是否真实存在于源文中，标记 `verified / unverified_span` |

#### Component 2 · `core.artifact-inbox`（Stateful · Native · Projectable · `strong` revision）
- **职责**：物理隔离未审核候选，避免提取错误或模型幻觉污染正式资产库；
- **Command Library**：
  | Command | Mode | EffectProfile | Inverse |
  | --- | --- | --- | --- |
  | `inbox.list_candidates` | `read` | `none · reversible · inherent · free` | — |
  | `inbox.stage_candidates` | `propose` | `local · reversible · keyed · free` | `inbox.dismiss_batch` |
  | `inbox.check_overlap` | `read` | `none · reversible · inherent · free` | —（对照现有资产库返回 `NEW / ENHANCE / DUPLICATE / CONTRADICTS`） |
  | `inbox.review_candidate` | `mutate` | `local · reversible · keyed · free` | `inbox.review_candidate`（恢复原状态与内容） |
  | `inbox.mark_committed` | `mutate` | `local · reversible · keyed · free` | `inbox.reopen_candidate` |
  | `inbox.dismiss_candidate` | `mutate` | `local · reversible · keyed · free` | `inbox.reopen_candidate` |
- **Declared Events**：`artifact_inbox.candidates_staged`、`artifact_inbox.candidate_reviewed`、`artifact_inbox.contradiction_flagged`

#### Component 3 · `core.artifact-store`（Stateful · Native · Projectable · `strong` revision）
- **职责**：权威 Canonical Artifact 资产库，完整落盘不可变版本链、状态机、8 类有向关系边、七维度治理元数据与可选 `specRef`；
- **核心不变量**：
  - 状态跃迁（`draft → in_review → accepted → deprecated → archived`）**不递增内容版本 `version`**，仅追加 `activity[]`；
  - 实质内容变更必追加不可变 `versions[vN+1]`，并记录三元署名 `authoredBy / appliedBy / authority`；
  - **Rollback = Forward**：回滚至 `vK` 生成包含 `vK` 内容的 `vN+1`，历史永不重写；
  - `snapshot.data` 保持纯净业务内容，确保 `ifNoneMatch` 与回滚 `contentHash` 严格一致。
- **Command Library**：
  | Command | Mode | EffectProfile | Inverse |
  | --- | --- | --- | --- |
  | `artifact.get` / `artifact.query` | `read` | `none · reversible · inherent · free` | — |
  | `artifact.check_staleness` | `read` | `none · reversible · inherent · free` | —（比对 `derived_from` 锚定 `revision` 与源当前版本） |
  | `artifact.commit_new` | `mutate` | `shared · reversible · keyed · free` | `artifact.transition_status`（转 `archived`） |
  | `artifact.apply_version` | `mutate` | `shared · reversible · keyed · free` | `artifact.rollback` |
  | `artifact.transition_status` | `mutate` | `shared · reversible · keyed · free` | `artifact.transition_status`（恢复原状态） |
  | `artifact.link_relation` | `mutate` | `shared · reversible · keyed · free` | `artifact.unlink_relation` |
  | `artifact.unlink_relation` | `mutate` | `shared · reversible · keyed · free` | `artifact.link_relation` |
  | `artifact.rollback` | `mutate` | `shared · reversible · keyed · free` | `artifact.rollback` |
- **Declared Events**：`artifact.created`、`artifact.version_applied`、`artifact.status_changed`、`artifact.relation_linked`、`artifact.stale_detected`

#### Aggregate · `agg.artifact-pipeline`（遵循 `04-aggregate-spec.md`）
- **成员槽位**：`extractor`（required · owned）、`inbox`（required · owned）、`store`（required · owned）、`purposeRef`（optional · referenced）；
- **核心 Facade 命令**：
  - `artifact_pipeline.commit_candidate`（`mutate`，`shared · compensatable · keyed · free`，`rollbackOnFailure: true`）：
    1. 写入 `core.artifact-store`（按 `overlap.kind` 决定 `artifact.commit_new` 或 `artifact.apply_version`，或对 `DUPLICATE` 仅 `artifact.link_relation` 追加证据边）；
    2. 写入关联边（`derived_from` / `validates` / `contradicts` / `supersedes`）；
    3. 标记 `core.artifact-inbox` 该候选为 `committed`；
    - 任一步失败自动按逆序调用 `bus.undo` 执行 Saga 补偿，冲突时诚实返回 `partial_rollback`。

### 2.3 完整 7 步运行链路

1. **选源快照**：经 `bus.snapshot()` 获取带 `{ componentId, revision, contentHash }` 的源内容（Thread / Note / File）；
2. **Purpose 权重过滤**：读 `purposeRef`（如有），过滤无关过程噪音（Materiality Test）；
3. **双轨候选提取**：调用 `extractor.extract_candidates` 产出带四维分类与逐字节 `EvidenceSpan` 的候选；
4. **机械防幻觉核验**：调用 `extractor.verify_evidence` 逐字节核查 `span` 确实存在于对应 `revision` 源文，假引文强制标 `unverified_span` 拦截；
5. **查重与冲突侦测**：调用 `inbox.check_overlap` 产出 `NEW / ENHANCE / DUPLICATE / CONTRADICTS` 标记，高优标红对既有 `ACCEPTED` 资产的冲突；
6. **分级审定与原子入库**：建 `DRAFT` 可走 `OPTIMISTIC_UNDO`；晋升/更新 `ACCEPTED` 走审定面板（支持批量勾选与内联编辑）→ 触发 `artifact_pipeline.commit_candidate` 原子入库并建图；
7. **复用、运行与新鲜度巡检**：Chat `@artifact` 仅默认推荐非 `deprecated/archived` 资产；监控员按 `Currency` 周期 + `derived_from` 的 `ifNoneMatch` 检测上游变化，自动挂出 `stale` 提示。

### 2.4 共享 TypeScript 契约骨架（`src/lib/artifacts.ts`）

```ts
export const ARTIFACTS_API_PATH = '/api/artifacts';

export type EvidenceSpan = {
  sourceComponentId: string;
  sourceKind: 'thread' | 'note' | 'file' | 'external' | 'artifact';
  sourceName: string;
  sourceRevision: string;
  sourceContentHash?: string;
  verbatimSpan: string;
  verified: boolean;
};

export type OverlapAssessment =
  | { kind: 'new' }
  | { kind: 'enhance'; targetArtifactId: string; targetName: string; targetRevision: string; reason: string }
  | { kind: 'duplicate'; targetArtifactId: string; targetName: string; similarity: number }
  | { kind: 'contradicts'; targetArtifactId: string; targetName: string; targetRevision: string; reason: string };

export type ArtifactCandidate = {
  id: string;
  contentFingerprint: string;
  name: string;
  summary: string;
  sections: Array<{ id: string; title: string; body: string }>;
  classification: ArtifactClassification; // 来自 06-artifact-taxonomy.md
  evidence: EvidenceSpan[];
  overlap: OverlapAssessment;
  status: 'pending' | 'accepted' | 'edited' | 'rejected' | 'committed';
  extractorMode: 'deterministic' | 'llm';
  rejectionReason?: string;
  committedArtifactId?: string;
  stagedAt: string;
};

export type GovernanceMetadata = {
  provenanceSummary: string;
  authoredBy: string;
  appliedBy?: string;
  authority: string;
  scopeNote: string;
  lastReviewedAt?: string;
  reviewCadenceDays?: number;
  staleReason?: string;
};

export type ArtifactVersionRecord = {
  v: number;
  revision: string;
  at: string;
  authoredBy: string;
  appliedBy?: string;
  authority: string;
  note: string;
  sections: Array<{ id: string; title: string; body: string }>;
};

export type ArtifactRelationEdge = {
  id: string;
  type: ArtifactRelationType; // 8 条核心有向边
  targetId: string;
  targetRevision?: string;
  provenance?: string;
  createdAt: string;
};

export type CanonicalArtifact = {
  id: string;
  workspaceId: string;
  projectId: string | null;
  name: string;
  summary: string;
  status: Exclude<ArtifactLifecycleStatus, 'candidate'>;
  classification: ArtifactClassification;
  governance: GovernanceMetadata;
  currentVersion: number;
  versions: ArtifactVersionRecord[];
  relations: ArtifactRelationEdge[];
  activity: Array<{ id: string; at: string; by: string; action: string; detail?: string }>;
  createdAt: string;
  updatedAt: string;
};
```

---

## Part III · MVP 技术路径与明确边界

### 3.1 MVP 唯一验收目标（End-to-End 黄金闭环）
在本地运行的 Thylas 中，用户完成一次真实闭环：
1. 在 Chat（或 Artifacts 页）打开提取面板，显式勾选 **Thread 对话 / Note / File** 作为源；
2. 服务端执行真实提取（配了 AI Key 走 LLM 语义轨 + Purpose 权重；未配 Key 诚实降级确定性轨）→ 自动跑完 **逐字节引文防幻觉核验** + **`NEW / ENHANCE / DUPLICATE / CONTRADICTS` 查重冲突检测**；
3. 用户在审核列表中看到清晰证据与分类标签，内联编辑/勾选接受，点击提交 → 通过 `agg.artifact-pipeline` 原子化落盘为 **磁盘持久化的 Canonical Artifact**；
4. 刷新浏览器、重启服务后资产完整保留；在详情页可查看七维度治理头、四维分类、关系边、版本历史并执行一键前向回滚；回到 Chat 输入 `@` 可直接引用刚沉淀的 `ACCEPTED` 资产（`DEPRECATED` 自动排除）。

### 3.2 五条务实技术选型（复用仓库现有设施，零重型依赖）

| 维度 | MVP 技术选型 | 理由与演进缝 |
| --- | --- | --- |
| **持久化** | 复用 Line 1 `createFileStateStore`（`<dataDir>/artifacts/` 本地原子 JSON 落盘，按 `workspaceId` 隔离） | 与已交付的 Google Calendar 连接器存储同构，本地零 Postgres 迁移阻塞；接口抽象好后二期可无缝切 Drizzle 表 |
| **提取引擎** | 双轨可插拔：`server/ai/` 统一模型调用（JSON Schema 结构化输出）+ 确定性规则离线兜底 | 离线单测与无 Key 本地体验 100% 可跑；诚实标 `extractorMode`，绝不冒充模型推理 |
| **防幻觉校验** | 纯软件确定性子串/空白归一化校验（`verifyEvidenceSpans`） | 零模型成本，100% 拦截模型编造不存在的原文引文 |
| **查重与冲突** | MVP 零向量库：标题规范化 + 类别 + Trigram/Token Jaccard 查重；LLM 提取时附带同类 `ACCEPTED` 摘要列表识别 `CONTRADICTS` | 500 条内毫秒级响应、完全可解释；二期接入 Line 2 本地混合检索（FTS + 轻量 Embedding） |
| **前端平滑迁移** | 升级现有 `src/state/artifacts.ts` & `artifactCandidates.ts` 为 `local \| api` 双模（对齐 `chat.ts` / `user.ts`）；保留旧 `kind` 到四维 `classification` 的纯映射函数 | 零破坏现有 UI 页面与已有 7 条种子展示，同时立刻打通真实后端持久化 |

### 3.3 MVP 明确不做（严守边界，留给 Phase 2）
- 不做 USOS 可视化表单构建器（契约预留 `specRef`，一期不写表单设计器）；
- 不做 `Executable` 真实沙盒/Compute 代码执行调度；
- 不做“每轮对话静默在后台自动跑 LLM 提取”（MVP 坚持**显式触发或由秘书提示后用户点击**，防止烧账单和队列垃圾）；
- 不做 Quemira WebGL 3D 星空渲染（MVP 先产标准 `relations[]` 图谱数据 + 详情页关系导航）；
- 不做多租户云同步与跨组织联邦引用。

---

## Part IV · 具体分波次执行方案（Wave A1 → A5）

每波均设硬过关门禁（`tsc` + `eslint` + `vitest`），每波可独立提交验收。

### Wave A1 · 共享契约与纯算法模块（~35 min）
- **新增 / 修改**：
  - `src/lib/artifacts.ts`（新建）：导出四维 Taxonomy 常量与类型、核心数据契约、旧 `ArtifactKind → ArtifactClassification` 兼容映射、`verifyEvidenceSpan()`（空白归一化逐字节校验）、`assessOverlap()`（标题/Trigram 查重）、`/api/artifacts` Wire 协议与校验器；
  - `src/lib/artifacts.test.ts`（新建）：覆盖 Taxonomy 校验、旧 `external` 迁移映射、引文核验正反例、查重与去重指纹稳定性。
- **门禁**：`npx tsc --noEmit`、`npx eslint src/lib/artifacts*.ts`、`npx vitest run src/lib/artifacts.test.ts` 全绿。

### Wave A2 · 3 个 Line 1 Artifact 组件 + `agg.artifact-pipeline`（~1.5 h）
- **新增**：
  - `server/components/core/artifactStore.ts`（`core.artifact-store`：强版本、状态与版本分离、前向回滚、关系边 CRUD、新鲜度检查）；
  - `server/components/core/artifactInbox.ts`（`core.artifact-inbox`：指纹幂等暂存、查重冲突检出、审核编辑、提交回写）；
  - `server/components/core/artifactExtractor.ts`（`core.artifact-extractor`：消费快照 + Purpose 权重、确定性轨 + 可注入 `LlmExtractFn` 轨 + 强制引文校验）；
  - `server/aggregates/templates/artifactPipeline.ts`（`agg.artifact-pipeline`：含原子化 `artifact_pipeline.commit_candidate` Facade 与 Saga 回滚）；
  - `server/components/core/artifacts.test.ts`（3 个组件全部跑通 `runComponentConformanceSuite` 8 条不变量 + 假引文拦截 + `CONTRADICTS` 检出 + Facade 提交与失败 Saga 回滚）。
- **门禁**：3×8 Conformance + 管线专项单测 100% 通过，`tsc` / `eslint` 零告警。

### Wave A3 · 服务端 HTTP API 与本地原子持久化（~1 h）
- **新增 / 修改**：
  - `server/routes/artifacts.ts`（新建）：严格 B1 鉴权（`session → workspace 成员校验 → safeSegment`），挂接基于 `createFileStateStore` 的 `ComponentRegistry + ThylasBus + AggregateManager`，暴露 REST 端点：
    - `GET /api/artifacts?workspaceId=...&status=...&category=...`
    - `POST /api/artifacts`（直接人工新建）
    - `GET /api/artifacts/:id`
    - `POST /api/artifacts/:id/versions`（追加新版本，带 `expectedRevision` 409 乐观锁）
    - `POST /api/artifacts/:id/status`（状态跃迁，不涨版本）
    - `POST /api/artifacts/:id/rollback`（前向回滚）
    - `POST /api/artifacts/:id/relations`（建立/删除关系边）
    - `POST /api/artifacts/extract`（拉取选中源快照 + 可选 Purpose 权重 → 走 `extractor` → 写入 `inbox` → 返回含 overlap 与引文校验结果的候选）
    - `GET /api/artifacts/inbox` · `PATCH /api/artifacts/inbox/:candidateId` · `POST /api/artifacts/inbox/commit`
  - `server/router.ts`（修改）：挂载 `ARTIFACTS_API_PATH`；
  - `server/routes/artifacts.test.ts`（新建）：真实 HTTP 路由单测（`401/403/400/409`、冷重启持久化、提取→审核→提交→回滚全链路）。
- **门禁**：真实 HTTP 测试全绿，零临时文件残留。

### Wave A4 · 前端双模接入 + 升级 `ExtractPanel` 与 Artifacts 治理面（~1.5 h）
- **新增 / 修改**：
  - `src/services/artifacts/client.ts`（新建）：类型安全的 `/api/artifacts` 客户端；
  - `src/state/artifacts.ts` & `src/state/artifactCandidates.ts`（修改）：升级为 `local | api` 双模，后端不可用时优雅保留本地原型能力，后端就绪时全走真实 API 持久化；
  - `src/pages/chat/ExtractPanel.tsx`（修改）：
    - 选源扩展为 **Thread 当前对话 + Notes + Workspace Files** 多选（显示源版本号）；
    - 候选卡片展示 **主/辅语义类别徽标**、**`NEW / ENHANCE / DUPLICATE / CONTRADICTS` 关系徽章**、**原文证据高亮与核验状态（`✓ Verified` / `⚠ Unverified`）**、**`explicit` vs `inferred` 标记**与 `extractorMode` 诚实标签；
    - 支持一键全部接受已核验项、内联改名/改类/改正文、冲突项显式确认；
  - Artifacts 详情页（修改）：展示四维分类标签、七维度治理头（含 `authored by · applied by · authority`）、有向关系边跳转列表、版本历史 Diff 与一键前向回滚按钮。
- **门禁**：`npm run check`、`npx eslint`、`npm test`、`npm run build` + 实机浏览器 `1440×900` Dark/Warm/Light 视觉验收。

### Wave A5 · 生态闭环：Purpose 权重 + Chat `@artifact` 复用 + 新鲜度巡检（~1 h）
- **修改**：
  - 提取请求自动读取当前 Workspace/Project 的 `SpaceOverview`（`Purpose + Current Focus`）注入权重提示；
  - Chat `Composer` / `InvokePalette` 的 `@artifact` 列表接入真实 `ACCEPTED` 资产（自动过滤 `deprecated / archived`，显式绑定后写入 `ContextSnapshot`）；
  - 接入 `artifact.check_staleness`：比对 `derived_from` 源 `revision` 与当前版本，在 Artifacts 详情页诚实展示 `stale` 提示并提供“重新核对”入口；
  - `server/artifacts.e2e.test.ts`（新建）：验证“对话 + 笔记提取 → 查重冲突 → 审定提交 → `@artifact` 跨线程引用 → 源更新后触发 `stale` 检测”全链路。
- **门禁**：端到端测试 + 全仓 `npm run check && npm run build` 全部通过。

---

## 执行总看板（总预估：~5.5 小时协作工时 / 约 2,600–3,500 行含单测）

| 波次 | 核心产出 | 自动化过关门禁 | 状态 |
| --- | --- | --- | --- |
| **Wave A1** | `src/lib/artifacts.ts` + 纯函数校验与查重 | `artifacts.test.ts` + `tsc` + `eslint` | ⬜ 待启动 |
| **Wave A2** | 3 个 Line 1 Artifact 组件 + `agg.artifact-pipeline` | 3×8 Conformance + Facade Saga 单测 | ⬜ 待启动 |
| **Wave A3** | `server/routes/artifacts.ts` + 本地原子落盘 | 真实 HTTP 路由与冷重启持久化单测 | ⬜ 待启动 |
| **Wave A4** | 前端双模状态 + 升级 `ExtractPanel` 与治理详情页 | 全套单测 + Build + 浏览器 3 主题验收 | ⬜ 待启动 |
| **Wave A5** | Purpose 权重 + Chat `@artifact` + `stale` 新鲜度闭环 | 端到端闭环集成测试 + 全仓 Build | ⬜ 待启动 |
