# Thylas 对话系统 — MVP 设计方案（Architecture & System Design）

**Date:** 2026-12-23
**Status:** 正式系统设计方案（直接指导 M2 / M3 开发落地）。
**Governing boundary:** [MVP-BOUNDARY-SPEC.md](MVP-BOUNDARY-SPEC.md)（冻结的零多余管线红线与消融协议）
**Execution plans:** [plans/INDEX.md](plans/INDEX.md) · [M1](plans/M1-ui-ux-plan.md)（已完成）· [M2-1](plans/M2-1-contracts-and-persistence-plan.md) · [M2-2](plans/M2-2-context-assembly-and-stream-plan.md) · [M2-3](plans/M2-3-space-overview-and-project-threads-plan.md) · [M2-4 & G1](plans/M2-4-ablation-and-g1-plan.md) · [M3 & G2](plans/M3-persistence-closeout-plan.md)
**Baseline & references:** [SPEC.md](SPEC.md) · [AUDIT.md](AUDIT.md) · [product/definition.md](../../product/definition.md) · [product/gsc/MANIFESTO.md](../../product/gsc/MANIFESTO.md) · [06-boundary-correction.md](../../research/conversational-canvas/06-boundary-correction.md)

**状态标记**（沿用仓库规范）：
- **`[C]`** 已拍板设计决策（含 2026-12-22 边界拍板与 2026-12-23 设计方案拍板）
- **`[I]`** 当前仓库已实现（附真实代码路径，主要为 M1 UI/UX 与本地契约）
- **`[P]`** 本方案设计的 M2 / M3 工程方案（待编码落地）
- **`[D]`** 明确延后（只留契约/接口槽，MVP 界面与运行时不实现）

---

## 1. 设计目标与产品定位

### 1.1 解决的核心问题 `[C]`

普通 AI Chat 面对复杂项目难题时，会系统性出现四个失真：
1. **上下文边界模糊**：用户不知道模型到底读了哪些文件、有没有被静默截断。
2. **多轮状态漂移**：聊到第 4 轮，早期约束被遗忘，用户被迫反复粘贴背景。
3. **跨线程与跨材料割裂**：同一个项目里拆出几条讨论线时，结论散落在各自聊天记录里，无法按引用复用。
4. **过程不可追溯**：源文件修改后，旧回答看起来依然“正确”，系统从不提醒依据已过期。

**Thylas 对话系统 MVP 的设计主张 `[C]`**：不靠堆叠隐式 Agent Pipeline 去“替用户变聪明”，而是通过**确定性软件层**建立四件可感知、可核对的机制：
- **显式绑定与预算门禁**（传统 Composer + `@` 显式对象绑定 + 禁止静默截断）
- **逐字节一致的不可变快照与漂移检测**（`ContextSnapshot` + 纯版本号比对 `Drift`）
- **同 Project 共享 Thread 与显式 `@thread` 跨线程引用**（共享而不自动串味）
- **人手 L1 回写 `SpaceOverview` + 溯源 Note 沉淀**（零额外 LLM 调用，版本可回退）

### 1.2 2026-12-23 新增冻结决策（相对 `MVP-BOUNDARY-SPEC.md` 增量）`[C]`

| 编号 | 设计决策 | MVP 落地方式 | 明确不做 |
| --- | --- | --- | --- |
| D-D1 | **严格零多余 Pipeline** | 每轮严格 **1 次** `/api/ai/stream` 流式调用；传统 Composer + Budget Gate + Snapshot + L1 回写 | Sectory 改写、Evaluater、路径探索、Swarms 运行时、自动 RAG |
| D-D2 | **同 Project 共享 Thread + `@thread` 引用** | 同一 `projectId` 下所有 Thread 在 `ProjectDetail` 可见、共享一份 `SpaceOverview`；Composer 支持 `@thread` 显式绑定同项目其他 Thread（读取其结构化摘要/最近结论片段） | 跨 Thread 自动全量注入、跨 Workspace 越权引用 |
| D-D3 | **Stages 与外部评估接口仅做契约预留** | Thread schema 预留可选 `stages?: ThreadStage[]`；对话模块输出只读 `TurnAuditEvent` 事件契约供未来元认知/效果评估/科学性评价模块消费 | MVP 界面不画 Stage 进度条，不实现流程生成系统，不在对话内运行评估器 |
| D-D4 | **与 Move UP / Compute 的分工** | Move UP 作为上层设计哲学，不硬编码进 MVP 单轮链路；Compute 预制框架（第三层）属于外部执行面，MVP 不在对话内调用 | 对话内自动触发 Compute 框架或 DSL 面板生成 |

---

## 2. 总体系统架构

### 2.1 分层架构图

```mermaid
flowchart TB
  subgraph UI["Frontend Surface (React 19 · Single-Canvas Craft)"]
    ChatPage["ChatPage & ChatDock (src/pages/chat/*) [I]"]
    ProjectThreads["ProjectDetail Shared Threads Panel [P]"]
    Composer["Traditional Composer + @ InvokePalette + BudgetGate [I/P]"]
    PurposePanel["PurposePanel (Slide-Over · L1 Write-Back & Rollback) [I]"]
    SnapshotUI["SnapshotView & Drift Badge [I]"]
  end

  subgraph Core["Deterministic Client Core (Zero Extra LLM Calls)"]
    Resolver["contextResolver.ts (note / file / board / purpose / thread) [P]"]
    Budget["context-budget.ts (32k chars gate + manual range) [I]"]
    Snapshot["snapshot.ts (immutable ContextSnapshot + Drift) [I/P]"]
    AuditBus["evaluationHooks.ts (read-only TurnAuditEvent seam) [P]"]
    Stores["Stores: chat.ts / spaceOverview.ts / notes.ts / uploads.ts [I]"]
  end

  subgraph Server["Local Node API Server (server/router.ts · B1 Auth Order)"]
    AiStream["POST /api/ai/stream (server/ai-handler.ts) [I/P]"]
    ChatApi["GET/PUT /api/chat/state (server/routes/chat.ts) [I/P]"]
    ConvApi["CRUD /api/conversations (server/routes/conversations.ts) [I/P]"]
    SpaceApi["GET/PUT /api/space-overview (server/routes/spaceOverview.ts) [P]"]
    FilesApi["GET /api/files/:id/text (server/routes/files.ts) [P]"]
  end

  subgraph Storage["Local Durable Truth"]
    PG["Local Postgres (conversations + messages + projects + files)"]
    SpaceFile["space-overview.json + revision history"]
    IDB["Browser IndexedDB (local uploaded file bytes)"]
  end

  ChatPage --> Composer
  ChatPage --> PurposePanel
  ChatPage --> SnapshotUI
  ProjectThreads --> Stores

  Composer --> Resolver
  Resolver --> Budget
  Budget --> Snapshot
  Resolver --> IDB
  Resolver --> FilesApi

  Snapshot -- "1x streaming call (context + prompt + history)" --> AiStream
  Snapshot --> AuditBus
  Stores --> ChatApi
  Stores --> ConvApi
  PurposePanel --> SpaceApi

  ChatApi --> PG
  ConvApi --> PG
  SpaceApi --> SpaceFile
```

### 2.2 职责边界（严格分离原则）

| 层级 | 拥有什么 | 明确禁止 |
| --- | --- | --- |
| **UI 层（`src/pages/chat/*`, `ProjectDetail.tsx`）** | 渲染单画布对话、显式绑定条、内联预算门禁、快照抽屉、L1 回写菜单、同 Project Thread 共享列表 | 偷偷拼装未展示给用户的隐式 prompt；渲染未接通的假按钮 |
| **确定性客户端核心（`src/lib/*`, `src/services/chat/*`）** | 文本解析、预算核算、区间截断、快照冻结、版本号漂移比对、发出只读 `TurnAuditEvent` | 发起任何额外的 LLM 调用；自动修改 `SpaceOverview` 或 `Notes` |
| **本地服务端（`server/*`）** | `session → membership → read/write` 鉴权（B1）、单次流式代理（`/api/ai/stream`）、`conversations`/`messages` 持久化、`space-overview.json` 读写 | 隐式跨 workspace 读取；在 `PUT /api/chat/state` 时丢失 `projectId`/`archivedAt`/`meta.contextSnapshot` |
| **外部预留消费者（非 MVP）** | 未来元认知调节、效果评估、科学性评价、GSC 正式写入、WAM / Swarms / Compute 预制框架 | 不反向侵入 MVP 数据真源 |

---

## 3. 核心领域模型与数据契约

### 3.1 实体关系（含 Project 共享 Thread）

```mermaid
erDiagram
  WORKSPACE ||--o{ PROJECT : contains
  WORKSPACE ||--o{ CONVERSATION_THREAD : owns
  PROJECT ||--o{ CONVERSATION_THREAD : "shares (nullable project_id)"
  PROJECT ||--o| SPACE_OVERVIEW : "shared purpose (project scope)"
  WORKSPACE ||--o| SPACE_OVERVIEW : "default purpose (workspace scope)"
  CONVERSATION_THREAD ||--o{ MESSAGE : contains
  MESSAGE ||--o| CONTEXT_SNAPSHOT : "frozen in meta.contextSnapshot"
  CONVERSATION_THREAD }o--o{ CONVERSATION_THREAD : "explicit @thread ref"
  MESSAGE ||--o{ PROVENANCE_NOTE : "explicit user save-back"
```

### 3.2 `SourceKind` 与 `ContextSource`（`src/lib/chat.ts`）

在 M1 已实现的 `SourceKind` 基础上增加 **`'thread'`**，支持同 Project 下显式 `@thread` 引用：

```ts
export type SourceKind =
  | 'workspace'
  | 'file'
  | 'note'
  | 'board'
  | 'purpose'
  | 'thread'      // [P] 新增：显式引用同 Project/Workspace 的另一条 Thread
  | 'gsc'         // [I] 契约预留，MVP 诚实标明未接通
  | 'integration'; // [I] 契约预留，MVP 诚实标明未接通

export type ContextSource = {
  id: string;
  kind: SourceKind;
  name: string;
  sourceId?: string;
  detail?: string;
  sizeChars?: number;
  range?: { start: number; end: number };
};
```

### 3.3 `Conversation`（即 `Thread`）与预留 `stages` 契约

不新建 `threads` 表，继续复用 `conversations` 表（`server/persistence/schema.ts:29-44`）：

- **DB 增量迁移（M2-1 `[P]`）**：
  - `conversations.project_id text`（nullable；索引 `(workspace_id, project_id)`）
  - `conversations.stages jsonb`（nullable，MVP 界面不渲染、不读写，仅为未来流程生成系统预留结构槽）
  - `messages.meta jsonb` 类型由 `{ model: string; ms: number }` 扩展为 `{ model: string; ms: number; contextSnapshot?: ContextSnapshot }`

```ts
/** [D] 仅契约预留：对应设计草案中多阶段 Thread（如 Phase 01..06），MVP 界面不实现 */
export type ThreadStage = {
  id: string;
  index: number;
  title: string;
  goal: string;
  status: 'pending' | 'active' | 'done';
};

export type Conversation = {
  id: string;
  title: string;
  createdAt: number;
  messages: Message[];
  context: ContextSource[];
  /** 可空：非空时表示归属某 Project，并在该 Project 内共享 */
  projectId?: string | null;
  /** 可空：ISO 时间戳，非空表示已归档 */
  archivedAt?: string | null;
  /** [D] 契约预留：未来流程生成系统写入，MVP 保持 undefined */
  stages?: ThreadStage[];
};
```

### 3.4 `ContextSnapshot` 与 `@thread` 确定性解析规则 `[P]`

所有 8 种 `SourceKind` 在 `src/services/chat/contextResolver.ts` 中的确定性解析规则如下（**零 LLM 摘要，全部纯函数确定性抽取**）：

| `kind` | 读取来源 | `sourceVersion` 规则 | 实际进入 `excerpt` 的内容 | 未读取/不可读时的诚实策略 |
| --- | --- | --- | --- | --- |
| `purpose` | `SpaceOverview`（优先读当前 Thread 所属 `projectId`，否则读 `workspaceId` 默认） | `v${overview.version}` | `serializeSpaceOverview(overview)`（Purpose / Current Focus / Open Work / Next Focus） | `version === 0` 时写 `unreadReason` |
| `note` | `src/state/notes.ts` | `v${note.version}` | `title + "\n\n" + body`（若设 `range` 则精确切片并标 `truncated: true`） | 已被删除时标 `missing` + `unreadReason` |
| `file` | ① 浏览器本地上传优先读 `IndexedDB`（`uploads.ts`）；② 仅服务端文件调 `GET /api/files/:id/text`（鉴权） | `updatedAt` 或 content hash 前 8 位 | 仅限文本格式（`.md`/`.txt`/`.csv`/`.json`），支持 `range` 手动切片 | 二进制（`.pdf`/`.png`/`.parquet`）明确标 `unreadReason`，不伪造内容 |
| `board` | `src/data/selectors.ts` + `localBoardStore` | `board.updated` 或 `cardCount:edgeCount` | 确定性文本化：Section 列表 + Card 标题/正文 + Edge 关系 | 不存在时标 `missing` + `unreadReason` |
| `thread` | 同 Workspace（且若当前 Thread 有 `projectId`，优先/限定同 `projectId`）的另一条 `Conversation` | `msgCount:${n}:last:${lastAt}` | **防膨胀确定性切片**：`Thread title` + 最近 N 条（默认 3 条）已完成 `assistant` 回答正文（或用户手动 `range` 切片）；**绝不递归展开被引用 Thread 自己的快照**（防循环与指数膨胀） | 禁止引用自身；空 Thread 或已删除时标 `unreadReason` |
| `workspace` | `workspaces` store | `ws` | `Workspace: <name>` 及基础说明 | 无 |
| `gsc` | 无 MVP 运行端 | `ref` | `""` | 固定 `unreadReason: "GSC runtime endpoint is not wired in this build."` |
| `integration` | 无 MVP 运行端 | `ref` | `""` | 固定 `unreadReason: "Connected app is reference only — retrieval is not wired yet."` |

> **逐字节一致铁律 `[C]`**：发送前 `contextResolver` 生成唯一的 `ContextSnapshot`。发往 `POST /api/ai/stream` 的 `contextEntries` 直接取自 `snapshot.entries.filter(e => e.excerpt.length > 0)`，服务端按固定模板顺序拼装，客户端落盘 `message.meta.contextSnapshot`。自动化测试断言：**发往上游模型的上下文字符串与 `contextSnapshot.entries` 的拼接结果逐字节一致**。

### 3.5 `SpaceOverview`（Project 共享优先）`[I/P]`

- **作用域解析规则 `[C]`**：
  - 若当前 Thread 存在 `projectId` → 读写作用域键 `project:${projectId}`，对应本地路径 `<dataDir>/space-overview/projects/<projectId>.json`；**该 Project 下所有 Thread 共享此文件**。
  - 若当前 Thread 无 `projectId` → 读写作用域键 `ws:${workspaceId}`，对应本地路径 `<dataDir>/space-overview/workspaces/<workspaceId>.json`。
- **L1 写入闭环（已实现前端契约 `src/lib/space-overview.ts`、`src/state/spaceOverview.ts` `[I]`）**：
  - 写入前保存当前版本到 `revisions[]`（保留最近 20 版）；
  - 每次写入 `version + 1` 并记录 `SpaceProvenance { threadId, messageId, snapshotId, excerpt, updatedBy: 'user', at }`；
  - 支持在 `PurposePanel` 中一键撤销 / 回退到任意历史版本；
  - 回写后，同一 Project 下其他 Thread 历史消息若曾快照旧版本 `v(N-1)`，其 Drift 徽标会立即自动标出 `Purpose Space updated (vN-1 → vN)`。

### 3.6 Provenance Note（本地回存 + GSC Candidate 契约）`[P]`

- 允许将整条助手回答或选中片段一键保存为本地 Note（复用 `src/state/notes.ts`，扩展可选 `meta?: { gscCandidate?: NoteGscCandidateMeta }`）。
- `NoteGscCandidateMeta` 保留 `candidateKind: 'context_entry'`、`scope: { workspaceId, projectId }`、`provenance: { threadId, messageId, snapshotId, capturedAt }`。
- UI 明确标注 `Saved as local note (with snapshot provenance)`，不假称已同步至 GSC。

### 3.7 预留的外部评估与元认知接口（`evaluationHooks`）`[P/D]`

对应 `Thylas对话系统的设计草案.md` 中“职责清晰分离，元认知调节、效果评估和科学性评价交给对应组件，对话组件只预留接口”的要求：

- 新增纯只读事件模块 `src/services/chat/evaluationHooks.ts`（MVP 默认仅挂载 no-op 监听器，**零额外模型调用、零阻塞主链路**）：

```ts
export type TurnAuditEvent = {
  eventType: 'turn.completed' | 'turn.stopped' | 'turn.failed' | 'purpose.writeback' | 'note.saved';
  at: number;
  workspaceId: string;
  projectId: string | null;
  threadId: string;
  messageId: string;
  model?: string;
  latencyMs?: number;
  snapshotId?: string | null;
  boundKinds?: SourceKind[];
  budgetUsedChars?: number;
  budgetLimitChars?: number;
  anyTruncated?: boolean;
  driftedSourceCount?: number;
};

export type TurnAuditObserver = (event: TurnAuditEvent) => void;
```

- **设计价值**：
  1. M2-4 跑 10 题消融实验时，评测脚本可直接订阅 `TurnAuditEvent` 自动采集每轮耗时、实际绑定源、预算占用、截断与 L1 回写轨迹，无需侵入 UI 代码；
  2. 未来接入独立元认知模块、科学性评审器或 GSC 观测图谱时，只需注册只读 observer，不改对话核心状态机。

---

## 4. 关键交互与端到端时序

### 4.1 一次难问题提问的完整时序

```mermaid
sequenceDiagram
  autonumber
  actor User
  participant Composer as Composer & BudgetGate
  participant Resolver as contextResolver + snapshot
  participant API as POST /api/ai/stream
  participant Store as chat.ts & spaceOverview.ts
  participant Hooks as evaluationHooks (no-op seam)

  User->>Composer: 绑定材料 (@file / @note / @thread / Purpose) + 输入问题
  Composer->>Resolver: 解析绑定对象文本与当前版本号
  Resolver-->>Composer: 返回预估占用 (used / 32,000 chars)
  alt used > 32,000 且未显式确认截断
    Composer-->>User: 内联展开 BudgetGate（移除 / 手动选段 / 显式确认截断）
    User->>Composer: 调整范围或勾选确认截断
  end
  User->>Composer: 按 Enter 发送
  Composer->>Resolver: captureSnapshot() 冻结不可变 ContextSnapshot
  Resolver->>Store: 写入 user message + 开始 streaming assistant message
  Resolver->>API: 发送 1 次请求 { prompt, history, contextEntries, provider, model }
  API-->>Store: SSE 增量 token 流（OpenAI-format SSE）
  API-->>Store: [DONE] + x-thylas-provider / x-thylas-model
  Store->>Store: 固化 assistant message.meta = { model, ms, contextSnapshot }
  Store->>Hooks: emit(TurnAuditEvent: turn.completed)
  opt 用户决定沉淀结论
    User->>Store: 点击 WriteBackMenu（设为 Current Focus / 加入 Open Work）
    Store->>Store: spaceOverview version+1 + 留版 + provenance（0 LLM 调用）
    Store->>Hooks: emit(TurnAuditEvent: purpose.writeback)
  end
```

### 4.2 六条核心交互流程（验收基准）

| 流程 | 用户动作 | 系统行为（确定性） | 诚实与安全底线 |
| --- | --- | --- | --- |
| **J-1 · 单线程难问题提问** | 在 `/chat` 或 `ChatDock` 绑定 `Purpose` + 2 份材料并提问 | 单次流式返回；消息底栏显示 `model · latency · N sources`；点击展开 `SnapshotView` 可逐条核对进入模型的原文片段与源版本 | 未读材料明确标 `Not read` 及原因 |
| **J-2 · 同 Project 共享与 `@thread` 跨线程引用** | 在 `ProjectDetail` 打开或新建属于该 Project 的 Thread A 与 Thread B；在 Thread B 的 Composer 输入 `@` 选择 Thread A | `ProjectDetail` 列出该 Project 全部 Thread；Thread A 与 B 共享同一 `SpaceOverview`；Thread B 显式绑定 `@thread:A` 后读取其标题与最近已完成结论（受 32k 总预算约束） | 绝不自动把 Thread A 的消息塞进 Thread B；禁止自引用与循环展开 |
| **J-3 · 超预算门禁** | 绑定超过 `32,000` 字符的多个长文档 | 发送按钮被门禁拦截，内联展开 `BudgetGate` 列出每项字符占比；用户可一键移除某项、编辑单文件起止字符区间、或显式勾选按上限截断 | 绝不静默截断；截断范围必须写入 `truncationReason` 并在快照可回放 |
| **J-4 · 源版本漂移预警** | 在 `Notes` 编辑被绑定的笔记，或回写更新 `SpaceOverview`，再回到旧 Thread | 历史消息自动出现 `Source updated` 轻提示；展开后展示 `captured v1 → current v2` | 仅做版本字符串比对，不自动重跑旧回答、不调 LLM |
| **J-5 · L1 Purpose 回写与回退** | 在某条回答上点 `Purpose ▾` → `Set as current focus` / `Add to open work` | 直接写入当前作用域 `SpaceOverview`，`version + 1`，记录 `provenance`；打开右上 `Purpose` 滑出抽屉可查看历史并一键回退 | 零额外 LLM 调用；不覆盖旧版历史 |
| **J-6 · 溯源 Note 沉淀** | 在助手回答上点 `Save as note` | 创建本地 Note，附带 `NoteGscCandidateMeta`（`threadId`, `messageId`, `snapshotId`），可在 `/notes` 中直接打开与二次编辑 | 明确标注“本地 Note（含快照溯源）”，不假称写入 GSC |

---

## 5. API 与持久化契约设计（M2 工程规格）

所有新增与修改接口严格遵守 **B1 鉴权顺序**：`session (401) → workspace membership (403) → read/write`。

### 5.1 `POST /api/ai/stream` 扩展（`src/lib/ai.ts` + `server/ai-handler.ts`）

- **解耦 `AI_MAX_PROMPT`** `[C]`：
  - `prompt` 继续受 `AI_MAX_PROMPT = 8000` 约束（仅约束用户本轮输入）。
  - 新增可选字段 `contextEntries?: AiContextEntry[]`，独立受 `CONTEXT_MAX_CHARS = 32_000`（服务端强制校验总字符数，同时将 `server/http.ts` 该路由的请求体上限适度放宽至 `256 KB` 以容纳 32k UTF-8 中文/代码 + 12 轮历史，仍远低于危险上限）。
- **请求体扩展 `[P]`**：

```ts
export type AiContextEntry = {
  sourceId: string;
  kind: string;
  name: string;
  sourceVersion: string;
  excerpt: string;
  truncated?: boolean;
  truncationReason?: string;
};

// POST /api/ai/stream body
type AiStreamRequestBody = {
  prompt: string;
  history?: AiHistoryItem[];
  contextEntries?: AiContextEntry[];
  provider?: string;
  model?: string;
};
```

- **服务端确定性拼装规则 `[P]`**：
  - 若 `contextEntries` 非空，在 `messages` 开头插入**唯一一条确定性 `system`（或前置 `user` 上下文块，视 provider 适配层 `anthropic.ts` / `openai-compatible.ts` 处理）**，格式严格固定、零改写：
    ```text
    [Bound Context — Read-Only Snapshot]
    --- [purpose] Space Overview (v3) ---
    <exact excerpt>
    --- [note] Method — how we measure (v2) ---
    <exact excerpt>
    [End of Bound Context]
    ```
  - 上游调用次数依然严格为 **1 次**。

### 5.2 修复 `GET / PUT /api/chat/state` 与 `/api/conversations`（解决 `G-1`）`[P]`

当前 `server/routes/chat.ts:159-199` 存在三个实测缺陷，M2-1 必须修复：
1. **多工作区错位**：当前写死 `session.workspaceIds[0]`。改为接受查询参数/请求体中的显式 `workspaceId`，校验 `session.workspaceIds.includes(workspaceId)`（否则 `403`）；缺省才回退 `session.workspaceIds[0]`。
2. **字段丢失**：`PUT` 事务重建行时必须同时写回 `conversations.projectId`、`conversations.archivedAt`、`conversations.stages` 与 `messages.meta`（含 `contextSnapshot`）；`GET` 同步读出并返回。
3. **单条快照大小防护**：服务端校验 `putChatStateBody` 中单条 `contextSnapshot` 累计 `excerpt` 字符数 `<= CONTEXT_MAX_CHARS`，防止撑爆 `8 MB` body 限制。
4. **`/api/conversations` 同步支持 `projectId`**：`GET /api/conversations?workspaceId=...&projectId=...` 供 `ProjectDetail` 页拉取共享 Thread 列表；`POST`/`PATCH` 允许设置或更新 `projectId`。

### 5.3 新增 `GET / PUT /api/space-overview`（`server/routes/spaceOverview.ts`）`[P]`

- **路由注册**：挂载到 `server/router.ts`（`SPACE_OVERVIEW_PATH = '/api/space-overview'`）。
- **查询参数**：`?workspaceId=<wsId>&projectId=<projectId?>`。
- **鉴权顺序**：`session (401) → workspace membership (403) → 若带 projectId 则校验该 project 属于该 workspace (404/403) → read/write`。
- **存储落地**：读写本地数据目录 `<dataDir>/space-overview/{workspaces/<wsId>|projects/<projectId>}.json`（原子写 `tmp + rename`），内含 `{ current: SpaceOverview, revisions: SpaceRevision[] }`（最多保留 20 版）。
- **并发保护**：`PUT` 携带 `expectedVersion`，不匹配返回 `409 conflict`。
- **前端双端存储**：`src/state/spaceOverview.ts` 复用 `src/state/chat.ts` 同款 `local | api` 双模式，在无后端/本地演示时无缝退回 `localStorage`，接通本地 server 时持久化到 `space-overview.json`。

### 5.4 新增文本文件读取端点 `GET /api/files/:id/text`（`server/routes/files.ts`）`[P]`

- 解决 `G-4`：客户端本地上传文件优先直接从 IndexedDB 读文本；对于仅存在服务端 `files` 表与本地存储的文件，提供受 B1 鉴权保护的纯文本读取接口（仅允许 `md / txt / csv / json`，超限截断或返回完整 UTF-8 + `updatedAt` 作为 `sourceVersion`；二进制文件返回 `{ readable: false, reason }`）。

---

## 6. UI/UX 表面契约（与 M1 已交付界面完全对齐）

M1 已按 Claude.ai 单画布质感重构了 `/chat` 与 `ChatDock`（见 `src/pages/chat/*` `[I]`），本设计方案明确保留其视觉与交互纪律，仅在 M2 / M3 做最小增量接入：

| 表面 | 当前状态 `[I]` | M2 / M3 增量 `[P]` |
| --- | --- | --- |
| **`/chat` 独立页（`ChatPage.tsx`）** | 单画布 `--bg-paper`、左上 `Threads ▾` 浮动切换器、右上 `Purpose` 滑出面板、底部居中传统 `Composer` | `ThreadsMenu` 增加按 Project 分组/归属标签；`Composer` 的 `@` 菜单补齐 `thread`、`purpose`、`gsc`（标未接通）映射；接通真实 `contextResolver` |
| **`ChatDock` 嵌入式抽屉** | 复用 `ChatCore`，紧凑态不占主画布 | 自动继承当前所在 `workspaceId` 与 `projectId`（当用户在 `/w/:wsId/p/:projectId` 打开 `⌘J` 时默认落入该 Project 共享范围） |
| **`ProjectDetail.tsx` 共享 Thread 区** | 当前有 `What should we work on next?` 快捷提问框 + `⌘J` | 在 `ProjectDetail` 增加精简的 **Project Threads** 列表区块（显示归属该 `projectId` 的全部共享 Thread，点击直接打开 `/chat` 或在 `ChatDock` 续聊，且共享同一份 `SpaceOverview`） |
| **`BudgetGate.tsx` & `SnapshotView.tsx`** | 已实现内联预算超额门禁、手动区间输入、不可变快照查看与漂移徽标 | M2-2 将占位 `file` 解析替换为真实文本读取，并新增 `@thread` 条目展示与漂移检查 |
| **`WriteBackMenu.tsx` & `PurposePanel.tsx`** | 已实现 L1 四目标一键回写、Undo 与历史版本回退 | M2-3 对接 `/api/space-overview` 落盘 `space-overview.json`；M3-1 在消息动作栏补齐 `Save as note`（附 `NoteGscCandidateMeta`） |

---

## 7. M1 现状盘点与 M2 / M3 实施路线

### 7.1 已完成（M1 `[I]`，commit `e1c67580`）
- 纯逻辑与单测：`src/lib/context-budget.ts`（+ test）、`src/lib/space-overview.ts`（+ test）、`src/services/chat/snapshot.ts`（+ test）、`src/lib/chat.ts` 扩展、`src/state/chat.ts`（+ test）、`src/state/spaceOverview.ts`。
- 单画布 UI：`src/pages/chat/{ChatPage,ChatCore,Composer,ThreadsMenu,PurposePanel,BudgetGate,SnapshotView,WriteBackMenu,CodeBlock}.tsx` 与 `chat.module.css`。

### 7.2 M2 实施清单（真实链路 + Project 共享 + 消融门禁 G1）`[P]`

1. **M2-1 · 数据契约与后端修复**：
   - Drizzle 迁移增加 `conversations.project_id` 与预留 `conversations.stages`；放宽 `messages.meta` 类型。
   - 扩展 `src/lib/chat.ts`（`SourceKind` 加 `'thread'`、`Conversation.stages?`）与 `src/lib/invoke.ts`（支持 `thread` / `purpose` / `gsc` 映射）。
   - 修复 `server/routes/chat.ts`（多 workspace 鉴权、保留 `projectId` / `archivedAt` / `stages` / `meta.contextSnapshot`）与 `server/routes/conversations.ts`（支持 `projectId` 过滤与写入）。
2. **M2-2 · 真实上下文组装与逐字节快照验证**：
   - 新增 `src/services/chat/contextResolver.ts`（覆盖 `note` / `file` [IndexedDB + `/api/files/:id/text`] / `board` / `purpose` / `thread`）与 `src/services/chat/evaluationHooks.ts`。
   - 扩展 `src/lib/ai.ts`、`src/services/ai/stream.ts` 与 `server/ai-handler.ts`（新增独立 `contextEntries` 与确定性上下文块拼装，保持 1 次调用）。
   - 补齐逐字节一致自动化测试与 `@thread` 防循环/防自引用测试。
3. **M2-3 · `SpaceOverview` 落盘与 `ProjectDetail` 共享 Thread 视图**：
   - 新增 `server/routes/spaceOverview.ts`（`GET/PUT /api/space-overview` + `space-overview.json` 原子写 + 20 版历史）并接入 `src/state/spaceOverview.ts`。
   - 在 `ProjectDetail.tsx` 增加同 Project 共享 Thread 列表，打通 `⌘J` 继承 `projectId`。
4. **M2-4 · 10 题 × 3 组消融实验与 G1 裁决**：
   - 严格按 [MVP-BOUNDARY-SPEC.md §9](MVP-BOUNDARY-SPEC.md) 在真实 UI 内跑完 10 题（7 道项目演进约束 + 3 道开放思辨）盲评；可附加验证 1–2 道跨 Thread `@thread` 综合题。
   - **G1 通过** → 进入 M3（Provenance Note 沉淀、全量 e2e、`SPEC.md` 收口）；**G1 未通过** → 自动触发 **M2.5（L2 最小自动提案维护循环）** 重跑 C 组。

---

## 8. 风险清单与护栏

| 风险 | 触发信号 | 防护机制 |
| --- | --- | --- |
| **`@thread` 引起上下文雪球膨胀** | Thread B 引用 Thread A，Thread A 又带 30k 快照 | 强约束：`@thread` 仅提取目标 Thread 的标题 + 最近 3 条助手回答正文（受 `range` 切片与总 32k 预算门禁约束），**绝不递归展开旧快照** |
| **本地文件与服务端文件状态割裂** | 浏览器 IndexedDB 里的新上传文件服务端读不到 | 明确客户端优先解析本地上传文本并通过 `contextEntries` 随请求发送；快照如实记录 `sourceVersion` |
| **静默截断破坏“输入诚实”主张** | 长文件被代码悄悄 `slice(0, 8000)` | 任何超预算必须经 `BudgetGate` 由人显式裁剪或确认，并在 `SnapshotEntry.truncationReason` 留痕 |
| **借“预留接口”偷塞 Pipeline** | 在 `evaluationHooks` 或 `stages` 里偷偷发起第二次模型调用 | 红线审计：`server/ai-handler.ts` 单次请求严格只发起 1 次上游调用；`evaluationHooks` 在 MVP 内强制只读、无网络副作用 |
| **与未来 Compute / GSC / WAM 冲突** | 对话系统自己造第二套任务运行器或假 GSC 库 | Compute 预制框架、WAM 编排、GSC 正式存储全部保持外部边界，对话系统仅消费只读输入并产出带 provenance 的本地候选对象 |

---

## 9. 实施 Todo List（可勾选进度跟踪）

### M1 · UI/UX 与本地契约（已完成）
- [x] `src/lib/context-budget.ts`（32k 预算核算与切片）+ 单元测试
- [x] `src/lib/space-overview.ts`（4 字段模型、L1 合并、20 版历史回退）+ 单元测试
- [x] `src/services/chat/snapshot.ts`（不可变 `ContextSnapshot` 与纯版本号 `Drift` 检测）+ 单元测试
- [x] `src/pages/chat/*` 单画布重构（`ChatPage` / `ChatCore` / `Composer` / `ThreadsMenu` / `PurposePanel` / `BudgetGate` / `SnapshotView` / `WriteBackMenu` / `CodeBlock`）

### M2-1 · 数据契约与后端持久化修复
- [ ] Drizzle 迁移：为 `conversations` 新增 `project_id`（外键 `projects.id`，`ON DELETE SET NULL`）与预留 `stages jsonb`；补齐 `migrate.test.ts` 用例
- [ ] 扩展 `server/persistence/schema.ts` 中 `messages.meta` 类型以包含 `contextSnapshot?: ContextSnapshot`
- [ ] 扩展 `src/lib/chat.ts`：`SourceKind` 新增 `'thread'`，`Conversation` 增加预留 `stages?: ThreadStage[]`
- [ ] 扩展 `src/lib/invoke.ts`：`toContextSource` 支持 `thread`、`purpose`、`gsc`（明确标注未接通，不静默丢弃），补齐单测
- [ ] 修复 `server/routes/chat.ts`：`GET / PUT /api/chat/state` 支持显式 `workspaceId` 并校验 B1 membership，读写保留 `projectId` / `archivedAt` / `stages` / `meta.contextSnapshot`，增加单条快照 `32,000` 字符上限校验
- [ ] 更新 `server/routes/conversations.ts`：`GET` 支持 `projectId` 过滤，`POST` / `PATCH` 支持写入和更新 `projectId`
- [ ] 补齐服务端路由与持久化的 Vitest 测试（含冷启动重开与跨 workspace `403` 用例）

### M2-2 · 真实上下文解析、流式组装与预留接口
- [ ] 新增 `GET /api/files/:id/text`（`server/routes/files.ts`）：按 B1 鉴权读取文本文件（`md / txt / csv / json`）并返回 `updatedAt` 作为 `sourceVersion`
- [ ] 实现 `src/services/chat/contextResolver.ts`：补齐 `note`、`file`（IndexedDB 优先 + 服务端回退）、`board`、`purpose`、`thread`（非递归，仅标题 + 最近 3 条完成态助手回答或手动选段）真实解析
- [ ] 接入 `src/services/chat/snapshot.ts`：替换 `file` 占位 stub，支持 `@thread` 的快照生成与漂移检测
- [ ] 新增 `src/services/chat/evaluationHooks.ts`：发出只读 `TurnAuditEvent`（纯观察契约，零网络副作用、零额外 LLM 调用）
- [ ] 扩展 `src/lib/ai.ts`、`src/services/ai/stream.ts` 与 `server/ai-handler.ts`：解耦 `contextEntries`（`CONTEXT_MAX_CHARS = 32_000`）与 `prompt`（`8_000`），提升请求体上限至 `256 KB`，固定格式确定性拼装并确保每轮严格 1 次上游调用
- [ ] 自动化验证：快照文本与实际发往上游载荷逐字节一致测试 + `@thread` 防循环/防自引用/非递归测试

### M2-3 · `SpaceOverview` 落盘与 Project 共享 Thread
- [ ] 新增 `server/routes/spaceOverview.ts` 并挂载至 `server/router.ts`：`GET / PUT /api/space-overview`（B1 鉴权、`expectedVersion` 乐观锁 `409`、原子写入 `space-overview.json` + 20 版历史）
- [ ] 改造 `src/state/spaceOverview.ts`：接入 `local | api` 双端持久化，支持 `project:<projectId>` 优先 / `workspace:<workspaceId>` 回退
- [ ] 更新 `src/pages/ProjectDetail.tsx`：新增 **Project Threads** 共享列表区，点击直接打开对应 Thread
- [ ] 更新 `ChatDock` 与 `ThreadsMenu`：在 `/w/:wsId/p/:projectId` 打开 `⌘J` 时默认继承 `projectId`，`ThreadsMenu` 显示 Project 归属标识
- [ ] 补齐 `Composer` 的 `@thread` 候选项展示（仅同 Project 下非当前 Thread）与联调验证

### M2-4 · 10 题 × 3 组盲评消融与 G1 门禁
- [ ] 固定同一项目主题的 10 道消融题（7 道项目演进约束 + 3 道开放思辨；可选附 1–2 道跨 Thread `@thread` 综合题）与盲评打分模板
- [ ] 在真实 UI 内跑完 A（裸 prompt）/ B（显式绑定材料）/ C（绑定材料 + `SpaceOverview`）三组并留存可复现快照记录
- [ ] 完成盲评并给出 **G1 裁决**：验证 `B ≥ 7/10` 不劣于 A 且 `C ≥ 6/10` 明确优于 B

### M2.5 · 条件分支：L2 最小维护循环（仅在 G1 未通过时启用）
- [ ] 仅当 G1 未通过时启动：每轮结束后增加 1 次显式只读提案调用，生成 `SpaceOverview` diff 供用户人工确认后写入并保留版本
- [ ] 使用 L2 自动维护的 `SpaceOverview` 重跑 C 组并重新评估 G1

### M3 · 溯源沉淀、全链路验收与文档收口（G2）
- [ ] 实现消息动作栏 `Save as note`：将助手回答（或选中片段）存为带 `NoteGscCandidateMeta`（`threadId` / `messageId` / `snapshotId` / `scope` / `sourceRefs`）的本地 Note
- [ ] 全链路端到端验收：绑定（含 `@thread`）→ 预算门禁 → 回答 → 回写 `SpaceOverview` → 存溯源 Note → 换浏览器/冷启动重开 → 漂移提醒 → 续问
- [ ] 更新 `docs/development/chat/SPEC.md` 第 6、7 节（移除已过时的 `context is declared, not read` 描述）并核对所有引用可追溯至快照，通过 **G2** 验收

