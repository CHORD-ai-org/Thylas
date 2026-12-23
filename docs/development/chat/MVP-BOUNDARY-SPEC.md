# Thylas Conversation System — MVP 边界规格书

**Date:** 2026-12-22（2026-12-23 增补系统设计方案联读索引）
**Status:** 正式边界规格书（目标契约）。描述**即将按阶段落地的 MVP 边界与契约**；不代表下列扩展已存在于当前代码。代码现状以本文 §7 及 [AUDIT.md](AUDIT.md) 为准。
**Companion docs:** [MVP-DESIGN.md](MVP-DESIGN.md)（完整系统设计方案，含同 Project 共享 Thread、`@thread` 显式引用与 `stages`/`evaluationHooks` 预留契约）· [SPEC.md](SPEC.md)（当前实现基线）· [plans/INDEX.md](plans/INDEX.md)（可执行计划系列 M1–M3）· [product/definition.md](../../product/definition.md) · [product/gsc/MANIFESTO.md](../../product/gsc/MANIFESTO.md) · [home-interaction/](../../home-interaction/README.md) · [06-boundary-correction.md](../../research/conversational-canvas/06-boundary-correction.md)

**标记约定**（沿用仓库规范）：
- **`[C]`** 已确认决策（含 2026-12-22 创始人拍板）
- **`[P]`** 提案（工程/契约建议，待评审后冻结）
- **`[I]`** 当前代码已实现事实（附路径）
- **`[Q]`** 开放问题（尚未裁定）
- **`[D]`** 明确延后（不在本 MVP 范围内）

---

## 0. 一句话定义与唯一假设

> **MVP 定义 `[C]`**：在本地环境里，让 `Thread` 成为可持久化、可重开、可核对的难问题工作台——用户通过传统模式 Composer 显式绑定工作区/项目/GSC/Purpose 材料，模型严格执行**单次流式回答**，每条回答固化不可变的上下文快照与源版本；用户可**一键将结论/约束/待办回写进 Purpose Space（L1，零额外 LLM 调用）**，并可显式将产物回存为带溯源的本地 Note。

> **核心假设 `[C]`**：对于同一个项目里的复杂问题（特别是跨材料、有既有约束、需要多轮推进的问题），当用户获得**确定性的上下文边界（显式绑定 + 诚实预算门禁）+ 可核对快照与版本漂移预警 + 可持续演化的 Purpose Space（L1 手动维护）**时，提问体验与回答质量明显优于“无边界裸问”，且能提供普通 Chat / 静态 Projects 结构上难以提供的连续性与可追溯性。

**关键清醒原则 `[C]`**：
1. 本 MVP **不包含任何多余的 Pipeline**——每轮对话严格 **1 次**模型流式调用。
2. 差异化来源不是“把模型包得更聪明”，而是**确定性软件层带来的输入诚实、证据固化与状态可演化**。
3. 真正的心理对照组不只是裸 prompt，还包括“手动把材料粘进 ChatGPT / Claude Projects 的认真用户”。如果只证明了“有背景比没背景好”，差异化主张不成立。

---

## 1. 术语冻结与层级关系

以下术语在本规格书及后续 MVP 实现中具有唯一含义，禁止混用。

| 术语 | 冻结定义 | 不等于 | 状态 |
| --- | --- | --- | --- |
| **Workspace** | 顶级权限与资源容器（长期的家）。成员身份、授权、文件归属均以它为边界 | Thread、Project | `[C]` |
| **Project** | Workspace 内的工作场景实体（已有 `projects` 表）；通过 `project_connections` 引用外部资源，不复制内容 | Workspace、Thread | `[I]` |
| **Thread** | 围绕某个具体难题、主题或持续工作建立的**独立持久工作空间**；承载对话流、显式绑定集合、Purpose 引用与产物引用。MVP 复用 `conversations` 表（加可空 `projectId`），**不新建 `threads` 表** | `Process`、临时聊天窗口、DSL 多组件容器 | `[C]` |
| **Conversation** | Thread 内部按时间排列的一次交流流；MVP 中一个 Thread 对应一条主对话流 | Project、整个工作区 | `[C]` |
| **Context Binding** | 用户主动挂在 Thread 上的**显式读范围**（对象引用集合）。**绑定 ≠ 自动全量注入**；受预算门禁约束 | 自动检索、RAG、全局记忆 | `[C]` |
| **Context Snapshot** | 某次发送时**实际进入模型请求的不可变记录**：对象 id、类型、源版本/更新时间戳、实际片段文本、字符/token 估算、是否截断及截断说明 | 装饰性 badge、UI 缓存 | `[C]` |
| **Drift（版本漂移）** | 当前绑定对象的最新版本号 / `updatedAt` 晚于某条历史消息 `contextSnapshot` 中记录的版本时，由软件层直接标出的事实提示 | 语义矛盾判断、自动重跑 | `[P]` |
| **SpaceOverview** | Purpose Space 在 MVP 中的**最小本地载体**（`space-overview.json`）：仅含 `purpose`、`currentFocus`、`openWork`、`nextFocus` 四项 + 版本历史。对话系统不自动改写它 | 完整 Purpose Space 运行时、Steward/Auditor | `[C]` |
| **L1 锚点回写** | 用户在回答中主动点击动作（设为 `currentFocus` / 加入 `openWork` / 更新 `purpose` 或 `nextFocus`）直接触发的**确定性写入**。零额外 LLM 调用，带版本快照与 provenance | 自动总结、自动 patch 提案（L2） | `[C]` |
| **Provenance Note** | 用户主动将回答或片段回存的本地 Note，元数据中预留 GSC `Context Entry candidate` 契约字段（`threadId` / `messageId` / `snapshotId` / `scope`） | 已入库的 GSC 正式条目 | `[C]` |

```mermaid
flowchart TB
  W["Workspace（权限与长期容器）"]
  P["Project（工作场景 · 引用不复制）"]
  T["Thread（conversations + projectId · 难问题工作台）"]
  B["Context Bindings（显式绑定集合）"]
  M["Message（单次流式回答 + 不可变 ContextSnapshot）"]
  SO["SpaceOverview（本地 space-overview.json · 版本化）"]
  N["Provenance Note（本地 note · 预留 GSC candidate 契约）"]

  W --> P
  W --> T
  P -. "可选归属 projectId" .-> T
  T --> B
  T --> M
  B -- "读取当前版本 + 预算门禁" --> M
  SO -- "作为只读绑定源之一" --> M
  M -- "L1 人手一键回写（0 额外 LLM）" --> SO
  M -- "显式回存 + 溯源元数据" --> N
```

---

## 2. 核心设计决定（2026-12-22 拍板）

| # | 决策 | 选择 | 排除的替代方案及理由 | 状态 |
| --- | --- | --- | --- | --- |
| D-C1 | **Pipeline 数量** | 每轮严格 **1 次**模型流式调用（A 最薄方案） | Sectory 改写、Evaluater 分流、路径探索、Steward 双调用——破坏 MVP 边界且掩盖核心变量 | `[C]` |
| D-C2 | **Purpose 维护方式** | **L1 直接进 MVP**：用户在回答上手动一键回写 `space-overview.json`，每次写入留版可回退、带溯源 | ① 纯死手写 JSON（测不出活的连续性，且像作弊 fixture）；② 每轮自动起草 patch（L2，多 1 次 LLM 调用，移入 G1 失败后的 M1.5 条件分支） | `[C]` |
| D-C3 | **Composer 形态** | **传统模式**：简洁多行输入框 + 现有 Context Bar 绑定条 + 诚实预算/截断提示 + 发送/停止 + 模型选择 | 在 Composer 加 `Non-goals` / `Unknowns` 等额外结构化表单槽位（先不增加输入摩擦，保持传统心智） | `[C]` |
| D-C4 | **Thread 实体策略** | 复用 `conversations` 表并增加可空 `projectId`，不新建 `threads` 表 | 新建独立 `threads` 表（引入双重会话真源，过度设计） | `[C]` |
| D-C5 | **GSC 回存载体** | 先落本地 Note，meta 预留 GSC `Context Entry candidate` 字段；GSC 写入入口隐藏，不放假按钮 | 造假写入端点或假按钮（违反 interaction contract“no fake controls”） | `[C]` |
| D-C6 | **运行环境** | 本地 server + 本地 Postgres；不碰部署环境 | 提前接云端/多租户部署（干扰核心假设验证） | `[C]` |
| D-C7 | **Canvas 关系** | 完全遵守 [06-boundary-correction.md](../../research/conversational-canvas/06-boundary-correction.md)：没有 Canvas 对话系统必须完整运行；MVP 不自动生成节点 | 把 Canvas 当主认知界面或每轮必触发支线 | `[C]` |

---

## 3. 责任边界与系统红线

### 3.1 责任矩阵

| 能力 | 归属 | MVP 处理方式 | 红线 |
| --- | --- | --- | --- |
| 显式绑定对象解析与读取 | Thylas 软件层 | 读取用户选中的 `note` / `file` / `board` / `workspace` / `purpose` / `gsc`（本地可读部分） | 绝不暗中拉取未绑定的文件或跨 workspace 数据 |
| 预算计算、截断提示、快照固化 | Thylas 软件层 | 发送前计算字符/token 预算；超额阻断或让用户显式选段/确认截断；发送后落盘不可变 `contextSnapshot` | 绝不静默截断，绝不伪造未进入模型的引用 |
| 源版本漂移检测（Drift） | Thylas 软件层 | 纯确定性版本号 / `updatedAt` 比对，在消息上显示 `source updated` | 绝不调用 LLM 去“判断漂移”，绝不自动重跑旧回答 |
| 语义生成与流式回答 | 单次 LLM 调用（`/api/ai/stream`） | 接收原始 prompt + trimmed history + 已组装并经用户确认的快照文本 | 绝不引入第二轮 LLM 改写、评估、规划或自检 |
| `SpaceOverview` 写入 | 用户显式触发（L1） | 一键回写 `space-overview.json`，保留旧版本快照与溯源 | 绝不允许模型自动写入或静默覆盖 |
| 推理编排 / 工具执行 / A2A | WAM | **不在 Thylas 内实现** | 绝不在对话系统内部重建 WAM 或伪造多 Agent |
| 持久共享上下文基础设施 | GSC | **独立基础设施**；MVP 仅留契约字段，不实现写入端点与灌入管线 | 绝不把 Thylas Note 偷换成 GSC 正式对象 |

### 3.2 明确排除（Out of Scope — MVP 严格禁止出现）

以下能力**禁止**在 MVP 代码中实现，亦禁止放置不可用的“装饰性按钮”：

1. **对话内多余 Pipeline**：`Sectory Agent` / prompt 改写、`Evaluater` / 简单-复杂分流、路径探索、`Planning & Orchestration`、多轮自检/反思循环。
2. **Purpose Space 自动化管线**：独立上下文 `Intent Capture`、基于执行证据的校验、多层 `Validator`、周期性 `Auditor`、自动 `Next Focus` 规划、`Steward` 自动维护（仅 **L2 最小提案维护** 保留为 G1 失败后的 M1.5 分支，见 §8）。
3. **GSC 灌入与整理管线**：`Light Up`、Meta Tag 分配、semantic detector、用户画像自动构建、项目文档自动构建、语义标题。
4. **“提取 Artifacts”管线**：自动从对话中抽取并批量建卡。
5. **自动上下文与检索**：RAG、embedding、向量库、自动相关性排序、自动记忆注入、未绑定文件隐式读取。
6. **多 Agent 与外部执行**：Coworker 1/2 协作、Tools 调用、联网搜索、深度研究、多模型自动路由。
7. **空间与界面扩张**：`Canvas` 自动生成节点、`Thread` DSL 与可组合多组件面板容器、Composer 内额外结构化表单（如 `Non-goals` / `Unknowns` 专用栏）。
8. **部署与商业化**：任何线上部署、计费拦截、跨浏览器/服务端文件字节同步（本地上传仍以 IndexedDB 为准，见 §7）。

---

## 4. 四大冻结契约

本节定义 MVP 必须冻结的 4 个最小数据契约。标注了相对于当前代码（`[I]`）的增量（`[P]`）。

### 4.1 Thread（复用 `conversations` 表，不新建表）

- **现状 `[I]`**：
  - `server/persistence/schema.ts:29-44`：`conversations(id, workspace_id, title, context, sync_version, created_at, updated_at, archived_at)`
  - `src/lib/chat.ts:73-79`：`Conversation { id, title, createdAt, messages, context }`
  - `src/lib/conversations.ts:10-20`：`ConversationDto` 无 `projectId`
- **MVP 增量 `[P]`**：
  - `conversations` 表新增可空列 `project_id text`（null 表示直接隶属于 Workspace、未归入某 Project 的 Thread）。
  - `Conversation` 与 `ConversationDto` 同步增加 `projectId?: string | null` 与 `archivedAt?: string | null`（确保归档状态不丢失）。
  - `SourceKind` 从 `'workspace' | 'file' | 'note' | 'board' | 'integration'` 扩展为增加 **`'purpose' | 'gsc'`**（与 `src/lib/invoke.ts:22` 已有的 `gsc` 分组对齐；`integration` 继续如实标记暂不支持读取）。

### 4.2 ContextSnapshot（消息级不可变证据）

- **现状 `[I]`**：
  - `server/persistence/schema.ts:59` 与 `src/lib/chat.ts:69`：`meta?: { model: string; ms: number }`
- **MVP 增量 `[P]`**：
  - `messages.meta` 扩展为 `{ model: string; ms: number; contextSnapshot?: ContextSnapshot }`。
  - 每次用户发送消息时，由软件层生成并冻结（发后不可变）：

```ts
export type SnapshotEntry = {
  sourceId: string;
  kind: 'workspace' | 'file' | 'note' | 'board' | 'purpose' | 'gsc' | 'integration';
  name: string;
  /** 读取时刻的源版本标识（如 note.version、spaceOverview.version、updatedAt ISO 或 content hash） */
  sourceVersion: string;
  /** 实际进入模型请求的文本片段（严格逐字节等于请求 payload 中对应块） */
  excerpt: string;
  /** 是否被用户手动选段或预算策略截断 */
  truncated: boolean;
  /** 若 truncated === true，必须给出诚实说明，如 "chars 0..3200 of 14820" 或 "user-selected range" */
  truncationReason?: string;
  /** 实际未读取时的诚实原因（如 integration 暂未接入检索、二进制暂不可读） */
  unreadReason?: string;
};

export type ContextSnapshot = {
  id: string;
  capturedAt: number;
  budget: {
    unit: 'chars';
    limit: number;
    used: number;
    overBudget: boolean;
  };
  entries: SnapshotEntry[];
};
```

- **硬约束**：
  1. `entries` 中拼接进模型的文本必须与实际发往 `/api/ai/stream` 的上下文 payload **逐字节一致**（M1 可验证门禁）。
  2. `unreadReason` 存在时（例如绑了 `integration` 或未同步的二进制文件），UI 必须在快照与消息证据上诚实展示“未进入模型”，绝不允许冒充已读。
  3. **漂移检测（Drift）**：渲染历史消息时，仅将 `entry.sourceVersion` 与当前对象的最新版本做确定性字符串比对；不一致则在消息元信息行轻标 `source updated`，点击可查看“快照版本 vs 当前版本”。

### 4.3 SpaceOverview（Purpose Space 本地最小载体 + L1 回写）

- **载体 `[C]`**：本地 workspace 目录下单文件 `space-overview.json`（及历史备份 `space-overview.history/` 或同文件内的版本数组 `revisions`——实现时二选一，必须支持回退与 diff）。
- **结构 `[P]`**：

```ts
export type SpaceProvenance = {
  threadId: string;
  messageId: string;
  snapshotId?: string;
  excerpt?: string;
  updatedBy: 'user';
  at: string; // ISO timestamp
};

export type SpaceWorkItem = {
  id: string;
  text: string;
  status: 'open' | 'done';
  provenance?: SpaceProvenance;
};

export type SpaceOverview = {
  schemaVersion: 1;
  workspaceId: string;
  /** 可选：关联某个 Project 时按 projectId 区分文件 */
  projectId: string | null;
  version: number;
  updatedAt: string;
  purpose: string;
  currentFocus: string;
  openWork: SpaceWorkItem[];
  nextFocus: string;
  /** 每次 L1 回写或人工编辑的 provenance 记录 */
  lastProvenance?: SpaceProvenance;
};
```

- **L1 维护规则 `[C]`**：
  - 对话请求**只读** `SpaceOverview`（作为 `kind: 'purpose'` 绑定项进入 `ContextSnapshot`）。
  - 用户在任意助手回答或选中文本上可点击 **3 个确定性回写动作**（可在 MVP 界面内收敛为一个轻量「回写到 Purpose」菜单，避免工具栏喧宾夺主）：
    - 设为 `Current Focus`
    - 加入 `Open Work`（或将已有项标为 `done`）
    - 更新 `Purpose` / `Next Focus`
  - **原子留痕**：每次写入 `version + 1`，保留上一版快照，附带 `SpaceProvenance`；允许一键撤销/回退到上一版。
  - **未来接缝 `[P]`**：将来 Purpose Space 的 `Steward`（或 M1.5 的 L2 提案循环）只需要产出符合同构字段的提案，经人确认后写入同一个 `space-overview.json`，读端零改动。

### 4.4 Provenance Note（本地回存契约，预留 GSC 迁移缝）

- **现状 `[I]`**：Chat 内代码块已有 `Save as note`，落到本地 Notes store。
- **MVP 增量 `[P]`**：扩展为允许将任意助手回答或选中段落存为本地 Note，并在 Note 元数据中附带预留契约：

```ts
export type NoteGscCandidateMeta = {
  /** 预留 GSC 语义类型，MVP 不向 GSC 服务端发送 */
  candidateKind: 'context_entry';
  scope: { workspaceId: string; projectId: string | null };
  provenance: {
    threadId: string;
    messageId: string;
    snapshotId: string | null;
    capturedAt: number;
  };
};
```

- **诚实约束**：UI 文案必须写明“保存为本地 Note（已记录来源快照）”，**不得**宣称“已写入 GSC”。GSC 正式写入入口在真实端点就绪前保持隐藏。

---

## 5. 传统模式 Composer 与预算门禁规格

按创始人决定 **`[C]`**：**Composer 维持传统模式**，不引入 `Non-goals`、`Unknowns` 等结构化提问表单栏。

### 5.1 保留的传统结构

沿用 [SPEC.md](SPEC.md) §4 的克制布局：
1. **顶部 Context Bar**：已绑定的 `ContextSource` chip 列表（含 `+ Add context` 与 `@` 对象调用触发）；点击 chip 可查看解析状态（字符数、源版本、是否截断、移除）。
2. **主体 `<textarea>`**：纯文本多行输入，`Enter` 发送、`Shift+Enter` 换行，自动增高至约 9 行后滚动。
3. **底部工具栏**：添加上下文 · 附加（同一套绑定选择器）· 模型选择 · 发送/停止。**不放置**联网搜索、深度研究、语音、Canvas 生成、GSC 写入等假按钮。

### 5.2 与 `AI_MAX_PROMPT` 的解耦（重要）

- **现状 `[I]`**：`src/lib/ai.ts:58` 定义 `AI_MAX_PROMPT = 8000`（字符），`AI_MAX_HISTORY = 12`，`AI_MAX_HISTORY_ITEM = 4000`。
- **边界要求 `[P]`**：
  - `AI_MAX_PROMPT = 8000` 继续只约束**用户本轮输入正文**，不要把绑定材料的文本硬塞进用户 prompt 字段去挤占 8,000 字符上限。
  - 新增独立的**上下文组装预算字段**（例如 `contextText` 或 `contextEntries`，总字符预算上限作为配置常量显式声明，并在发送前展示 `已用 / 上限`）。
  - 这样既不破坏现有 `/api/ai` 单轮 Ask 面板的契约，也让预算计算精确可核对。

### 5.3 诚实的预算门禁

当已绑定材料解析后的总字符数超过预算上限时：
- **禁止静默截断**，直接阻止盲发并内联提示（遵循 D-047，不弹 modal）：
  - 明确显示：`超出预算 N 字符` + 各绑定项占用列表；
  - 提供三个确定性动作：**① 移除某个绑定项**、**② 对大文件手动选段（起止行/字符范围）**、**③ 显式确认按上限截断**（勾选/点击后，截断区间写入 `SnapshotEntry.truncationReason`，用户可回放）。

---

## 6. Thread 页面最小形态（M2 阶段）

在 M1 假说通过 G1 后进入产品化（M2），Thread 页面仅保留 **4 个最小区块 + 1 个只读/L1 Purpose 区块**，不实现 DSL、动态画布或组件编排容器：

1. **标题与归属**：Thread 标题、可选 `Project` 标签、归档/重开/重命名。
2. **绑定区**：当前 Thread 的 `ContextSource` 列表、解析状态、字符占用、源版本漂移标记。
3. **对话流**：按时间展示 `user` / `assistant` 消息；助手消息附带轻量「查看快照」「源已更新（若有）」「回写到 Purpose（L1）」「存为 Note（含溯源）」。
4. **传统 Composer**：见 §5。
5. **Purpose 区块（侧栏或可折叠顶区）**：展示当前 `space-overview.json` 的四项内容、`version` 与最近一次回写溯源；提供手动编辑与版本回退。默认可一键绑定到当前 Thread。

---

## 7. 既有代码约束与真实隐患（开发前必读）

基于 2026-12-22 对仓库的实际审查，以下是落地本规格书必须处理的真实缺口，禁止忽略：

| # | 事实与代码位置 | 影响 | 处理边界 |
| --- | --- | --- | --- |
| G-1 | `server/routes/chat.ts:159-199`：`PUT /api/chat/state` 使用 `session.workspaceIds[0]` 并**全量删除再重建**该工作区所有 `conversations` 与 `messages`，且重建时**未写回 `archivedAt`** | 多工作区写入会错位；一旦加入 `projectId` / `contextSnapshot`，若不同步改 PUT 映射就会被静默抹掉 | 阶段 1 必须把 `projectId`、`archivedAt`、`meta.contextSnapshot` 纳入读写闭环，并补并发/重开测试 |
| G-2 | `src/lib/chat.ts:16` 的 `SourceKind` 缺少 `gsc` / `purpose`，而 `src/lib/invoke.ts:22` 已有 `gsc` 分组且 `toContextSource` 对 `gsc` 返回 `null` | `@` 选了 GSC 或 Purpose 对象后落不进 `Conversation.context` | 阶段 1 统一扩展 `SourceKind` 与 `toContextSource` 映射 |
| G-3 | `server/routes/ai`（`POST /api/ai/stream`）当前无会话鉴权，见 [00-existing-system-audit.md](../../home-interaction/00-existing-system-audit.md) §3 | 本地阶段影响小，但涉及读取服务端文件/本地 `space-overview.json` 时必须走会话与 workspace membership 校验（B1） | 新增读取/回写 `space-overview.json` 或服务端文件的接口必须遵守 `session → membership → read/write` 顺序 |
| G-4 | 本地上传文件字节存在浏览器 IndexedDB（`src/state/uploads.ts`），服务端 `/api/files` 未同步 | 若上下文组装仅在服务端做，服务端读不到浏览器本地上传的文本文件 | MVP 明确：文本类绑定优先在客户端解析（覆盖本地上传的 `.md`/`.txt`/`.csv`/`.json`）并在发送时随请求携带组装结果与源版本号；若某文件仅存在于服务端，由服务端鉴权读取 |
| G-5 | `src/lib/chat.ts:197` 对单条 `messages.blocks` 限制 `<= 32`；`server/routes/chat.ts:148` 请求体上限 8 MB | 把过大的 `SnapshotEntry.excerpt` 塞进 `messages.meta` 会撑爆 `PUT /api/chat/state` 的 8 MB 上限 | `excerpt` 必须受上下文预算上限约束；超过阈值须提示用户缩范围 |
| G-6 | `src/lib/chat.ts:99` 全量替换在 `409 conflict` 时客户端不自动 replay | 两开浏览器标签同时改 Thread 会丢最后一次改动 | MVP 保持明确报错提示刷新，不在本轮重写 CRDT/同步引擎 |

---

## 8. 规划层里程碑与检查点（UI/UX 先行：M0 → M1 → M2 → M3）

**[C] 2026-12-22 创始人调整**：改为 **UI/UX 先行**。理由：本 MVP 的核心主张包含“只有在 Thylas 里才能真正问好难问题”的**现场体感**，先做出可交互的真实界面，才能在真实的绑定、预算门禁、快照查看与 L1 回写体验里完成验证。

**防返工护栏 `[P]`**：UI/UX 先行阶段仍死守三条红线——① 不加多余 Pipeline；② 不造假按钮（未接通的能力标 disabled 或隐藏）；③ 先走薄数据层/本地契约让界面真能点通，待 G1 通过后再做重服务端加固。

| 里程碑 | 核心目标 | 关键交付 | 通过条件 |
| --- | --- | --- | --- |
| **M0 · 边界冻结** | 锁定术语、红线、四大契约与消融方案 | 本文档落盘；[SPEC.md](SPEC.md) 更新现状标注 | **已完成**（待确认 `Q-C1`、`Q-C2` 默认值） |
| **M1 · UI/UX 完整落地（界面先行）** | 把 **Thread 四区块页 + 传统模式 Composer + Purpose 区块 + L1 回写 + 快照/漂移 UI** 先做完、做顺 | ① 视觉/交互与信息层级对齐现有 Quiet Computationalism；② 四区块 Thread 页（标题归属 / 绑定区 / 对话流 / 传统 Composer）+ 可折叠 Purpose 区块；③ 预算超额内联门禁、快照展开抽屉/面板、`source updated` 漂移标识；④ L1 一键回写菜单与撤销/版本查看；⑤ 补齐前端所需最小契约（`projectId`、`SourceKind`、`contextSnapshot`、`SpaceOverview`） | 所有可见控件真生效（无假按钮）；重开/刷新后绑定、快照、Purpose 状态一致；**人能在这个真实界面里自然完成一次“绑材料 → 看预算 → 提问 → 查快照 → L1 回写”** |
| **M2 · 真实链路打通与消融证伪** | 接通真实上下文组装与后端持久化，直接在 M1 的真实界面里跑消融 | ① 显式绑定对象解析为真实请求文本（客户端覆盖 IndexedDB 本地上传，服务端按鉴权读）；② 修复 `PUT /api/chat/state`（保留 `projectId`、`archivedAt`、`contextSnapshot`）并打通 `space-overview.json`；③ 在真实 UI 上跑 10 题（7 道演进/约束 + 3 道开放思辨）× A/B/C 三组盲评 | 快照与真实 payload 逐字节一致；可重复跑完 10 题 × 3 组盲评 |
| **G1 · 核心检查点（Go/No-Go）** | 判定核心假设是否成立 | 盲评统计结果 + 真实 UI 体感复盘（见 §9） | **通过**：C 明显优于 B → 进入 M3。<br>**不通过**：触发条件分支 **M2.5** |
| *M2.5 · 条件分支（仅 G1 失败触发）* | 引入 **L2 最小自动提案维护循环**（回答后 +1 次 LLM 调用生成 Purpose Patch 提案，人工审批后写入，保留历史） | 最小提案器 + 审批写入 + 在同一 UI 上重跑 C 组 | 若重跑仍不优于 B → 正式停止并重审差异化主张 |
| **M3 · 沉淀闭环与交付** | 跑通端到端“问 → 核对 → 回写 → 存 Note → 续问” | Provenance Note 回存（含 `NoteGscCandidateMeta`，诚实标明未写 GSC）；端到端回归测试；正式更新 [SPEC.md](SPEC.md) | 端到端全绿；无任何伪造引用、无任何假按钮；`npm run check` / `npm test` 绿 |
| **G2 · 交付检查点** | 判定 MVP 是否可收口交付 | 证据包（消融结果 + 端到端验证 + 文档一致性） | B ≥ A、C > B、全链路可回溯快照且无伪造引用，三者同时成立 |

---

## 9. 消融实验设计（防假阳性 / 假阴性条款）

为了防止“测试自欺”，实验协议必须在运行前写死：

1. **同一项目主题**：10 道题必须围绕**同一个真实项目主题**展开，否则 `SpaceOverview` 缺乏共享语义，C 组测试无效。
2. **双题型拆分**（诚实边界）：
   - **A 类 · 项目演进与约束型难题（7 题）**：涉及既有决定、非目标、跨文件矛盾、下一步推进，其中至少 **2–3 题为多轮递进题**（验证连续性与不漂移，而不只是单轮好坏）。
   - **B 类 · 开放思辨展开题（3 题，参考《Thylas Benchmark》风格）**：用于诚实检验 `SpaceOverview` 在开放题上是否**无负作用**（是否把回答拉窄成项目八股）。
3. **三组对照 + 一把外部参考尺**：
   - **A 组**：裸 prompt（无绑定、无 Purpose）
   - **B 组**：显式绑定材料（无 Purpose）
   - **C 组**：显式绑定材料 + `SpaceOverview`（按真实工作节奏经 L1 维护）
   - **参考尺**：审题者在盲评后自问——*“C 组的体验若手动搬进 ChatGPT / Claude Projects，第 3–5 轮后的差别体现在哪？”*（记录为定性发现，区分“回答质量优势”与“确定性工作流优势”）。
4. **四维盲评标准**（避免只凭文风打分）：
   - ① **约束遵守**：是否违反项目已定边界/非目标；
   - ② **未知诚实**：信息缺失时是否诚实标出 Unknown，而非脑补；
   - ③ **可接续性**：是否接着当前 Open Work 推进，而非从零科普；
   - ④ **可追溯性**：关键论断能否对回快照中的绑定材料。
5. **通过线（事前固定，运行后不得改）**：
   - **B vs A**：B 至少 **7/10** 不劣于 A；
   - **C vs B**：在整体 10 题中 C 至少 **6/10** 明确优于 B，且在 **A 类（7 题）中至少 5/7** 优于 B；**B 类（3 题）不得出现系统性倒退**（最多 1/3 劣于 B）。

---

## 10. 未来 Pipeline 接入契约（防长歪条款）

以下能力均不在 MVP 内，但**未来一旦启动，必须遵守本节边界**，不得另起炉灶修改 `conversations` / `messages` 的核心真源：

| 未来模块 | 合法输入 | 合法输出 | 禁止行为 |
| --- | --- | --- | --- |
| **Sectory / Evaluater / 路径探索**（来自头脑风暴画布） | 读取 `Thread` 的 `ContextSnapshot` 与绑定列表 | 产出新的提案或独立执行记录（关联 `threadId`） | 禁止静默改写用户原始消息或跳过 Snapshot 偷塞上下文 |
| **Purpose Steward / M1.5 (L2)** | 读取 `SpaceOverview` + 对话记录 | 产出结构化 Patch 提案，**必须经人审批**后以 `version + 1` 写入同一 `space-overview.json` | 禁止无确认直接覆盖 `purpose` / `currentFocus` / `openWork` |
| **GSC 写入端点与灌入管线** | 消费 `ProvenanceNote` 中的 `NoteGscCandidateMeta` | 进入 GSC `candidate → review → commit` 流程 | 禁止在对话请求中自动把助手回答直写为 GSC 正式知识 |
| **“提取 Artifacts”管线** | 读取 `Thread` 与 `ContextSnapshot` | 生成 `Artifact Candidate`（带 provenance 回链） | 禁止绕过人工确认直接创建 Canonical Artifact |
| **Canvas Update 支线** | 消费对话系统发出的结构化事件与状态 | 选择性渲染可视化节点（符合 [06-boundary-correction.md](../../research/conversational-canvas/06-boundary-correction.md)） | 禁止成为对话主链路终点或持有语义权威 |

---

## 11. 遗留开放问题

| ID | 问题 | 归属阶段 | 默认处理 |
| --- | --- | --- | --- |
| Q-C1 | 上下文组装预算上限设为多少字符（如 24k / 40k / 按模型窗口比例）？ | M1 前 | 先用固定保守常量（如 `32_000` 字符），按测试模型实际窗口微调 |
| Q-C2 | `space-overview.json` 存按 `workspace` 一份还是按 `projectId` 一份？ | M1 前 | 若 Thread 有 `projectId` 则优先读 `projectId` 对应文件，否则读 workspace 默认文件 |
| Q-C3 | `SpaceOverview` 的历史版本存独立 `history/` 目录还是同文件 `revisions[]`？ | M1 实现时 | 独立文件或截断上限的 `revisions[]`（保留最近 20 版），避免主文件膨胀 |
| Q-C4 | Overview 首页输入框与 `/chat` 的界面合并何时执行（`home-interaction` Q1）？ | M2 之后 | MVP 期间不强行改默认 landing `/overview`，先验证 `Thread` 本身 |
| Q-C5 | 本规格书与 `product/definition.md` 中“对话不是主记录”的长期措辞是否统一修订？ | M0 评审 | 统一口径：**Workspace 是长期的家，Thread 是难问题攻坚台，Conversation 是台上的发言流** |
