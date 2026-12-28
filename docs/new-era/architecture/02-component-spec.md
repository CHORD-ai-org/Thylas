# Thylas Component — 独立设计规范（Line 1 · Unit 1）

**Date:** 2026-12-27  
**Author / Origin:** ceaserzhao (CHORD AI) · Focused Architecture Spec  
**Status:** `[P]` Focused Draft v0.1 *(本篇只聚焦 **`Component`** 单一对象的内部结构、基础协议、Command Library 与客观效应语义；不混写 Bus 路由、Aggregate 装配或 Coworker 认知机制)*  
**Parent Architecture:** [01-component-bus-aggregate.md](01-component-bus-aggregate.md) · [New Era Hub](../README.md)

---

## 1. 核心定位与职责边界

### 1.1 一句话定义

> **Component 是 Thylas 中具备独立身份、明确状态（或引用）边界、统一基础协议与专属 `Command Library` 的最小能力单元。**

Thylas 里的任何具体对象或能力——一段对话 Thread、一个本地文件库、一个 Google Calendar 连接器、一份 Purpose 文档、一块白板，甚至一个纯逻辑校验器——在系统底层都表现为同一个东西：**一个符合统一规范的 `Component` 实例**。

### 1.2 严格的“管什么 / 不管什么”切分

| Component 负责（内部职责） | Component 坚决不管（外部职责） |
| --- | --- |
| 持有自身状态，或代理指向外部真相源的只读/受控引用 | **不管权限归属与鉴权策略**（谁能调由外层策略决定） |
| 通过三层渐进自描述（Descriptor）向外界说明自己能做什么、不能做什么 | **不管审批流 / 是否需要 Human Approval**（见 §4.2：组件只诚实声明客观副作用，绝不写死“必须人工审批”） |
| 维护并执行自己的专属 `Command Library` | **不管跨组件联动与编排**（属于 Bus / Aggregate） |
| 诚实汇报自身健康状态（`active / degraded / unavailable`） | **不管调用方是谁**（人类、Coworker、脚本一视同仁） |
| 执行单命令原子操作、维护自身 `revision`、返回结构化结果与逆操作句柄 | **不耦合前端 UI 组件树**（前端面板只是可选的只读/交互投影） |

---

## 2. Component 的四维刻画（拒绝死板类继承）

不把 Component 写死成几套互斥子类，而是用四个正交维度刻画任意一个 Component：

| 维度 | 取值 | 含义与例子 |
| --- | --- | --- |
| **1. 状态形态（Statefulness）** | `stateful` · `reference-backed` · `stateless` | `stateful` 自持版本化状态（Thread、Note、PurposeDoc）；<br>`reference-backed` 引用不复制，按需访问外部源（Google Calendar、GitHub、本地目录）；<br>`stateless` 纯函数能力（预算计算器、格式校验器） |
| **2. 来源（Origin）** | `native` · `external-connector` · `mcp-bridged` · `custom` | `native` Thylas 内建；`external-connector` 走 OAuth/API 底座；`mcp-bridged` 外部 MCP Server 适配；`custom` 用户/领域扩展 |
| **3. 作用域（Scope）** | `global` · `workspace` · `project` · `thread` · `coworker-private` | 决定该实例的生命周期锚点与可见范围 |
| **4. 投影能力（Projection）** | `headless` · `projectable` | `headless` 纯后台能力；`projectable` 可在 Thread / Workspace 页面被渲染为可见交互面板（如文件视图、日历预览、Purpose 卡片） |

---

## 3. 统一基础协议（Uniform Base Protocol）

无论内部领域差异多大，**每一个 Component 都必须实现且仅需实现以下 5 个标准基础原语**：

```mermaid
flowchart LR
  C["Component Instance"]
  P1["1. inspect(depth)\nL0 Card · L1 Index · L2 Contract"]
  P2["2. health()\nactive · degraded · unavailable"]
  P3["3. snapshot(selector?)\nrevision + bounded state slice"]
  P4["4. execute(cmd, args, ctx)\natomic run + inverse + events"]
  P5["5. lifecycle(action)\ninit · pause · resume · dispose"]

  C --- P1
  C --- P2
  C --- P3
  C --- P4
  C --- P5
```

### 3.1 `inspect(depth)` —— 三层渐进式自描述
为了避免调用方（尤其是 Coworker）被海量工具 Schema 撑爆上下文，每个 Component 必须支持按深度分层暴露自身信息：

| 深度 | 返回内容 | Token 预算级 | 用途 |
| --- | --- | --- | --- |
| **`L0 · Card`** | `id`、`kind`、`origin`、`scope`、`health`、1 句 `summary`、`forWork`、`notFor`、`tags`、`commandCount` | ~40–60 tokens | 目录级粗筛：判断“这个组件跟当前任务有没有关系” |
| **`L1 · Index`** | `L0` + `Command Library` 目录表（每条命令仅返回 `commandId` + 1 句 `summary` + 客观效应标签） | ~150–300 tokens | 命令级定位：决定要调哪 1–2 个命令 |
| **`L2 · Contract`** | 指定 1–N 条命令的完整 `inputSchema`、`outputSchema`、`effect`、`preconditions`、`errorCodes`、`examples` | 按需加载 | 精确构造合法调用参数 |

### 3.2 `health()` —— 诚实健康自检
Component 必须诚实回报自身当前是否可用，**绝不假装正常或返回缓存假数据**：
- `active`：所有前置条件满足，可正常执行命令；
- `degraded`：部分只读/元数据仍可用，但核心连接或上游异常（例如 Google OAuth 令牌过期需重新授权、本地目录暂时不可达），必须附带机器可读 `reasonCode` 与人类可读说明；
- `unavailable`：未配置凭据或依赖缺失（例如 `.env.local` 尚未填 OAuth Client ID）；
- `paused` / `disposed`：已被显式暂停或销毁。

### 3.3 `snapshot(selector?)` —— 一致性状态切片
- `stateful` 与 `reference-backed` 组件支持按可选 `selector`（例如时间窗、行范围、子路径、字符上限）返回只读状态切片，并强制携带当前 **`revision`** 与 **`truncated` 截断标记**；
- 这直接承接了 Thylas 对话系统的 **byte-exact `ContextSnapshot`** 需求：任何读入上下文的数据都能精确追溯到 `(componentId, revision, selector)`。

### 3.4 `execute(commandId, args, ctx)` —— 原子命令执行
执行单条 `Command Library` 中的命令，内部遵循严格四步：
1. **Contract Check**：按 `inputSchema` 校验入参；
2. **Precondition & Revision Check**：检查前置条件与可选 `expectedRevision`（防止并发覆盖）；
3. **Idempotency Check**：对有副作用的命令检查 `ctx.idempotencyKey`，命中则直接回放上次结果；
4. **Atomic Execution**：执行领域逻辑，产出 `{ data, revision, inverse?, events[] }`。

### 3.5 `lifecycle(action)` —— 规范生命周期
```text
registered ──▶ active ⇄ paused
                  │
                  ├──▶ degraded (外部依赖异常，恢复后回 active)
                  ▼
               archived ──▶ disposed (释放句柄，保留不可变 id 审计引用)
```

---

## 4. Function / Command Library 深度设计

基础协议解决了“所有组件怎么统一接入”，而真正决定组件价值的是它专属的 **`Command Library`**。

### 4.1 命令设计的三条铁律
1. **语义粒度对齐工作意图，不对齐底层表操作**：暴露 `purpose.propose_patch` 或 `gcal.list_events`，而不是暴露 `sql.update_row` 或 `http.raw_request`。
2. **明确区分三种命令姿态（`mode`）**：
   - `read`：纯读取/计算，零状态变化；
   - `propose`：生成结构化变更草案（不直接改主干状态）；
   - `mutate`：直接修改组件状态（或对外触发动作）。
3. **失败即信息**：每条命令显式声明可能返回的领域错误码和恢复建议，不抛含糊的 `"Internal Error"`。

### 4.2 客观效应声明（`EffectProfile`）—— 彻底解耦 Human Approval

> **关键设计决定（回应“对 Human Approval 的存疑”）**：  
> **Component 绝不在自身契约里写死“必须人工审批”。**  
> 原因有二：(1) 审批不是组件的物理属性，而是随用户信任度、场景、工作区规则变化的外部策略；(2) 把“人工弹窗审批”焊死在每个写操作上，会让长周期 Agent 工作退化成无止境的弹窗确认。

因此，每条 Command 只诚实申报四个**客观物理事实（`EffectProfile`）**：

| 客观维度 | 可选值 | 回答的纯客观问题 |
| --- | --- | --- |
| **`mutation`** | `none` · `local` · `shared` · `external` | 是否改状态？影响面停留在局部草稿、共享工作区，还是越出 Thylas 边界触达外部系统？ |
| **`reversibility`** | `reversible` · `compensatable` · `irreversible` | 改完之后能不能一键精确回滚（`reversible`）、通过补偿动作撤回（`compensatable`），还是发出去就收不回来（`irreversible`）？ |
| **`idempotency`** | `inherent` · `keyed` · `non_idempotent` | 重复调用是否天然无害、需要靠 `idempotencyKey` 去重，还是无法保证幂等？ |
| **`cost`** | `free` · `low` · `medium` · `high` | 是否会消耗显著外部 API 配额、算力或费用？ |

**这样做带来的架构解放**：
- 对 `reversible`（可逆）的局部写操作，外层完全可以采用 **“先执行 + 留 `inverse` 一键撤销（Optimistic + Undo）”**，无需事事打断用户；
- 未来无论采用“人类审批”、“自动策略放行”、“预算内自主”、“第三者 Coworker 复核”还是“沙盒预演”，**Component 一行代码都不用改**——外部治理层只需读取 `EffectProfile` 即可做决策。

### 4.3 逆操作句柄（`InverseHandle`）作为一等能力
凡是声明 `reversibility: 'reversible'` 的 `mutate` 命令，**强烈要求**在返回结果中附带一个自包含的逆操作指令：
- 例：`files.rename({ id, to: 'b.md' })` 返回 `inverse: { commandId: 'files.rename', args: { id, to: 'a.md' }, expectedRevision: 'v2' }`；
- 例：`purpose.apply_patch({ patchId })` 返回 `inverse: { commandId: 'purpose.rollback', args: { targetRevision: 'v3' } }`。

“可逆性”越强，系统对“事前人工审批”的依赖就越低，Agent 的自主推进能力就越强。

---

## 5. 状态并发、错误语义与引用边界

### 5.1 乐观并发（`revision`）
- 任何 `stateful` Component 维护单调递增或内容哈希化的 `revision`；
- 写命令可携带 `expectedRevision`；若执行时组件已被其他用户或 Coworker 推进到更新版本，组件**绝不静默覆盖**，而是返回 `conflict` 错误并附带最新 `currentRevision`，由调用方决定重新读取合并还是放弃。

### 5.2 统一结构化错误集（8 类）

| Error Kind | 含义 | `retryable` |
| --- | --- | --- |
| `invalid_input` | 参数不符合 `inputSchema` | `false` |
| `precondition_failed` | 前置条件不满足（如组件处于 `paused`、目标不存在前置依赖） | `false` |
| `not_found` | 指定的子对象（如 `fileId`、`eventId`）不存在 | `false` |
| `conflict` | `expectedRevision` 过期或唯一约束冲突 | `true`（需重读后重试） |
| `degraded` | 组件健康异常（如 OAuth 被撤销、本地路径断开） | `false`（需修复连接） |
| `rate_limited` | 触达外部 API 或组件自身限流 | `true`（带 `retryAfterMs`） |
| `upstream_error` | 外部服务超时或 5xx | `true` |
| `internal_error` | 组件内部未预期故障 | `false` |

### 5.3 外部组件红线（`reference-backed`）
- 外部连接器组件（如 Google Calendar）**只保存加密凭据句柄与最小元数据**，不在组件内部私建全量同步副本；
- 凭据明文**绝不出现在** `inspect()`、`snapshot()`、`execute()` 返回值或 `events` 中。

---

## 6. 三个真实 Component 样板（对照 Thylas 现有与近期模块）

用三个具体样板检验规范是否足够紧致、无冗余：

### 样板 A：`connector.google-calendar`（External · Reference-Backed · Read-Only）
直接包装已交付的 `server/integrations/googleCalendar.ts`：
- **Descriptor**：`forWork: "Query calendars and upcoming events on demand"` · `notFor: "Creating, editing, or inviting calendar events"`
- **Health**：映射 `LiveIntegrationStatus`（`connected → active`，`expired/revoked → degraded(reason: 'oauth_revoked')`，未配 env → `unavailable`）
- **Command Library**：
  | Command | Mode | EffectProfile |
  | --- | --- | --- |
  | `gcal.list_calendars` | `read` | `mutation: none · reversible · inherent · cost: low` |
  | `gcal.list_events` | `read` | `mutation: none · reversible · inherent · cost: low` |
  | `gcal.probe` | `read` | `mutation: none · reversible · inherent · cost: low` |

### 样板 B：`core.purpose-doc`（Native · Stateful · Projectable）
承接对话 MVP 的 `space-overview.json`（4 字段：Purpose / Current Focus / Open Work / Next Focus）：
- **Descriptor**：`forWork: "Hold and version a project's shared purpose overview"` · `notFor: "Storing full chat logs or raw files"`
- **Snapshot**：返回四字段 JSON + `revision: "v4"`
- **Command Library**：
  | Command | Mode | EffectProfile |
  | --- | --- | --- |
  | `purpose.read` | `read` | `mutation: none · reversible · inherent · cost: free` |
  | `purpose.propose_patch` | `propose` | `mutation: local · reversible · keyed · cost: free` |
  | `purpose.apply_patch` | `mutate` | `mutation: shared · reversible (via rollback) · keyed · cost: free` |
  | `purpose.rollback` | `mutate` | `mutation: shared · reversible · keyed · cost: free` |

### 样板 C：`core.thread`（Native · Stateful · Projectable）
承接持久工作线程：
- **Command Library**：
  | Command | Mode | EffectProfile |
  | --- | --- | --- |
  | `thread.read_messages` | `read` | `mutation: none · reversible · inherent · cost: free` |
  | `thread.bind_context` | `mutate` | `mutation: local · reversible (unbind) · keyed · cost: free` |
  | `thread.unbind_context` | `mutate` | `mutation: local · reversible (bind) · keyed · cost: free` |
  | `thread.capture_snapshot` | `mutate` | `mutation: local · irreversible (append-only record) · keyed · cost: free` |

---

## 7. TypeScript 最小契约定义（可直接落入 `src/lib/component.ts`）

```ts
export type ComponentStatefulness = 'stateful' | 'reference-backed' | 'stateless';
export type ComponentOrigin = 'native' | 'external-connector' | 'mcp-bridged' | 'custom';
export type ComponentHealthState = 'active' | 'degraded' | 'unavailable' | 'paused' | 'disposed';

export type ComponentScope =
  | { kind: 'global' }
  | { kind: 'workspace'; workspaceId: string }
  | { kind: 'project'; workspaceId: string; projectId: string }
  | { kind: 'thread'; workspaceId: string; threadId: string }
  | { kind: 'coworker-private'; coworkerId: string };

/** Objective physical facts about a command's side effects — NEVER encodes approval policy. */
export type EffectProfile = {
  mutation: 'none' | 'local' | 'shared' | 'external';
  reversibility: 'reversible' | 'compensatable' | 'irreversible';
  idempotency: 'inherent' | 'keyed' | 'non_idempotent';
  cost: 'free' | 'low' | 'medium' | 'high';
};

export type CommandMode = 'read' | 'propose' | 'mutate';

export type CommandDefinition = {
  id: string;
  summary: string;
  mode: CommandMode;
  effect: EffectProfile;
  inputSchema: Record<string, unknown>;
  outputSchema?: Record<string, unknown>;
  preconditions?: string[];
  errorCodes?: ComponentErrorKind[];
};

export type ComponentCard = {
  id: string;
  kind: string;
  version: string;
  statefulness: ComponentStatefulness;
  origin: ComponentOrigin;
  scope: ComponentScope;
  projectable: boolean;
  health: ComponentHealthState;
  summary: string;
  forWork: string;
  notFor: string;
  tags: string[];
  commandCount: number;
};

export type ComponentHealthReport = {
  state: ComponentHealthState;
  checkedAt: string;
  reasonCode?: string;
  message?: string;
};

export type ComponentSnapshot<T = unknown> = {
  componentId: string;
  revision: string;
  capturedAt: string;
  truncated: boolean;
  selector?: Record<string, unknown>;
  data: T;
};

export type InverseHandle = {
  commandId: string;
  args: Record<string, unknown>;
  expectedRevision?: string;
};

export type ComponentDomainEvent = {
  type: string;
  payload: unknown;
};

export type ComponentErrorKind =
  | 'invalid_input'
  | 'precondition_failed'
  | 'not_found'
  | 'conflict'
  | 'degraded'
  | 'rate_limited'
  | 'upstream_error'
  | 'internal_error';

export type CommandExecutionContext = {
  idempotencyKey: string;
  expectedRevision?: string;
  traceId: string;
  issuedAt: string;
};

export type CommandResult<T = unknown> =
  | {
      ok: true;
      revision?: string;
      data: T;
      inverse?: InverseHandle;
      events?: ComponentDomainEvent[];
    }
  | {
      ok: false;
      error: {
        kind: ComponentErrorKind;
        message: string;
        retryable: boolean;
        retryAfterMs?: number;
        currentRevision?: string;
      };
    };

/** The minimal contract every Thylas Component implements. */
export interface ComponentInstance {
  readonly id: string;
  readonly kind: string;
  inspect(depth: 'L0'): ComponentCard;
  inspect(depth: 'L1'): ComponentCard & {
    commands: Array<Pick<CommandDefinition, 'id' | 'summary' | 'mode' | 'effect'>>;
  };
  inspect(depth: 'L2', commandIds?: string[]): ComponentCard & {
    commands: CommandDefinition[];
  };
  health(): Promise<ComponentHealthReport>;
  snapshot(selector?: Record<string, unknown>): Promise<ComponentSnapshot>;
  execute(
    commandId: string,
    args: Record<string, unknown>,
    ctx: CommandExecutionContext,
  ): Promise<CommandResult>;
  lifecycle?(action: 'init' | 'pause' | 'resume' | 'archive' | 'dispose'): Promise<void>;
}
```

---

## 8. 下一步聚焦收敛点（仅限 Component 本身）

在进入下一个单元（`Bus` 或 `Default Components 清单`）之前，只留 3 个关于 **Component** 本身的问题供你审定：

1. **Default Components 清单**：Thylas 第一批内置标准 Component 应该定哪几个？（建议最小 5 个：`core.thread`、`core.purpose-doc`、`core.files`、`core.artifact-note`、`connector.google-calendar`；白板 `core.board` 与 `core.gsc` 第二批）。
2. **`Projection`（前端视图投影协议）**：`projectable: true` 的 Component 如何告诉前端 Thread/Workspace 页面“把我渲染成什么卡片/面板”，同时不把 React 代码耦合进 Component？（例如声明 `projectionKind` + 消费标准 `snapshot()` 数据）。
3. **关于你存疑的“审批/放行机制”**：本篇已经把它彻底从 Component 里剥离干净（组件只申报客观 `EffectProfile` + `InverseHandle`）；等我们单讲 `Bus` 或 `Governance` 时，再专门讨论“**哪些靠 Optimistic + Undo 自动跑、哪些靠预算/规则放行、哪些极少数不可逆外部动作才需要人类确认**”。
