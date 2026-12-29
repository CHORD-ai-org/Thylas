# Thylas Component — 统一设计规范（Line 1 · Unit 1 · v1.0）

**Date:** 2026-12-29  
**Author / Origin:** ceaserzhao (CHORD AI) · Unified Architecture & Implementation Specification  
**Status:** `[P]` Unified Canonical Spec v1.0 *(本篇为 **`Component`** 单一单元的唯一权威设计文档，合并了协议、蓝图/实例生命周期、确定性快照与新鲜度探测、客观效应与逆操作语义、事件声明、前端无耦合投影、首批 5 个标准组件清册、MCP 桥接规范与可直接落地的 TypeScript 契约)*  
**Related Specs:** [01-component-bus-aggregate.md](01-component-bus-aggregate.md) · [01-memory-survey-mining.md](../coworkers/01-memory-survey-mining.md) · [CONNECTOR-FOUNDATION.md](../connectors/CONNECTOR-FOUNDATION.md) · [New Era Hub](../README.md)

---

## 1. 核心定位与硬边界

### 1.1 一句话定义

> **Component 是 Thylas 中具备独立身份、明确状态（或外部引用）边界、统一五原语协议、专属 `Command Library`、显式事件声明与可选无耦合视图投影的最小能力单元。**

在 New Era 架构中，Thylas 彻底取消“凌驾于 Coworker 之上的特权业务子系统”。无论是原生对象（`Thread`、`PurposeDoc`、`Files`、`Note`）、已落地的外部连接器（`Google Calendar`），还是任意外部 `MCP Server`，在系统底层都表现为同一个标准化对象：**一个符合本规范的 `ComponentInstance`**。

### 1.2 严格的“管什么 / 坚决不管什么”切分

| Component 负责（内部职责） | Component 坚决不管（外部职责） |
| --- | --- |
| 持有版本化自有状态，或代理指向外部真相源的受控引用 | **不管权限归属与三层鉴权**（`Self ∩ Workspace ∩ Project` 由 Bus 执行） |
| 通过三层渐进自描述（`L0 / L1 / L2`）暴露能力、事件与投影槽位 | **不管审批流与 Human Approval**（组件只诚实申报客观 `EffectProfile`，绝不写死“必须人工确认”） |
| 执行自身 `Command Library` 中的原子命令、维护 `revision`、返回 `inverse` 与领域事件 | **不管跨组件联动、事件路由、合并与环路熔断**（由 Bus / Aggregate 负责） |
| 诚实汇报实时健康状态（`active / degraded / unavailable`）与精确错误码 | **不管调用方是谁**（人类 UI、Coworker、Aggregate、脚本一视同仁） |
| 提供带 `revision`、`contentHash`、预算截断与零载荷新鲜度探测的 `snapshot()` | **不耦合前端 React 组件树**（前端只按 `ProjectionSpec` 消费数据并派发标准命令） |

### 1.3 与上下游架构的唯一接缝
- **面向 Bus / Aggregate（Line 1 上层）**：只通过 5 个基础原语（`inspect / health / snapshot / execute / lifecycle`）交互；
- **面向 Coworker Memory（Line 2）**：Coworker Memory 绝不私自复制外部组件正文，而是通过 `{ componentId, selector, observedRevision }` 版本指针锚定组件，并在读取时调用 `snapshot({ ifNoneMatch })` 做低成本新鲜度校验；
- **面向 Chat MVP**：`snapshot()` 的 `revision + contentHash + truncated` 直接承接对话系统的 byte-exact `ContextSnapshot` 审计契约。

---

## 2. 四维正交刻画与“蓝图 / 实例”分离

### 2.1 四维刻画（拒绝互斥类继承）

任意 Component 由四个正交维度完整描述，而不是写死成几套割裂的父类：

| 维度 | 取值 | 含义与示例 |
| --- | --- | --- |
| **1. 状态形态（Statefulness）** | `stateful` · `reference-backed` · `stateless` | `stateful`：自持强版本状态（`core.thread`、`core.purpose-doc`、`core.note`）；<br>`reference-backed`：引用不复制，按需读取外部源（`connector.google-calendar`、`core.files` 本地目录、外部 MCP）；<br>`stateless`：纯函数能力（格式校验、预算计算） |
| **2. 来源（Origin）** | `native` · `external-connector` · `mcp-bridged` · `custom` | `native`：Thylas 内建；`external-connector`：走 OAuth/加密存储底座；`mcp-bridged`：外部 MCP Server 封装；`custom`：领域插件 |
| **3. 作用域（Scope）** | `global` · `workspace` · `project` · `thread` · `coworker-private` | 决定实例的生命周期锚点、存储隔离分区与默认可见边界 |
| **4. 投影能力（Projection）** | `headless` · `projectable` | `headless`：纯后台能力；`projectable`：声明 `ProjectionSpec`，可投影到 Thread / Workspace 页面槽位 |

### 2.2 `ComponentDefinition`（类型蓝图）vs `ComponentInstance`（运行态实例）

为支持同一类组件在多个 Project / Workspace / 外部账号下独立实例化（例如：每个 Project 一份 `core.purpose-doc`，或同一用户同时挂载个人与工作两个 `connector.google-calendar`），必须严格区分**蓝图**与**实例**：

```mermaid
flowchart LR
  DEF["ComponentDefinition (Blueprint)\nkind · version · configSchema\ncommands · events · projection\ncreate(config, deps) · migrate()"]
  REG["ComponentRegistry (Host)"]
  I1["ComponentInstance #1\nid: cmp-purpose-proj-a\nscope: project(proj-a)"]
  I2["ComponentInstance #2\nid: cmp-purpose-proj-b\nscope: project(proj-b)"]
  I3["ComponentInstance #3\nid: cmp-gcal-work\nscope: workspace(ws-1)"]

  DEF -->|"register"| REG
  REG -->|"instantiate(config, scopedDeps)"| I1
  REG -->|"instantiate(config, scopedDeps)"| I2
  REG -->|"instantiate(config, scopedDeps)"| I3
```

- **`ComponentDefinition`（静态注册）**：描述某 `kind` 的元信息、版本号、`configSchema`、命令目录、事件目录、默认投影声明、工厂函数 `create(instanceMeta, config, deps)` 及可选版本迁移函数 `migrate(fromVersion, persistedState)`。
- **`ComponentInstance`（运行态对象）**：由宿主 `ComponentRegistry` 按具体 `id`、`scope`、`config` 与受限的 `ComponentRuntimeDeps` 实例化，生命周期独立，状态互不穿透。
- **宿主依赖注入红线（`ComponentRuntimeDeps`）**：组件只能通过宿主注入的 `storage`（已强制限定在当前 `instanceId + scope` 前缀下）、`idempotencyStore`、`secretResolver`（仅限授权连接句柄）、`clock` 与 `logger` 访问底层资源——**禁止组件绕过宿主直接全表扫描跨租户数据或读取全局环境变量中的他者凭据**。

---

## 3. 统一基础协议：五个正交原语

无论来源与领域差异多大，**每一个 `ComponentInstance` 都必须实现且仅需实现以下 5 个标准原语**：

```mermaid
flowchart LR
  C["ComponentInstance"]
  P1["1. inspect(depth, filter?)\nL0 Card · L1 Index · L2 Contract"]
  P2["2. health()\nactive · degraded · unavailable · paused · disposed"]
  P3["3. snapshot(options?)\nrevision · revisionStrength · contentHash · ifNoneMatch · budget"]
  P4["4. execute(cmd, args, ctx)\nbounded sync · timeout/abort · revision · idempotency · inverse · events"]
  P5["5. lifecycle(action)\ninit · pause · resume · archive · dispose"]

  C --- P1
  C --- P2
  C --- P3
  C --- P4
  C --- P5
```

### 3.1 `inspect(depth, filter?)` —— 三层渐进式自描述
为避免海量工具与事件 Schema 撑爆 Coworker 上下文窗口，组件信息按三层按需披露：

| 深度 | 返回内容 | 预算目标 | 用途 |
| --- | --- | --- | --- |
| **`L0 · Card`** | `id`、`kind`、`version`、`statefulness`、`origin`、`scope`、`health`、1 句 `summary`、`forWork`、`notFor`、`tags`、`commandCount`、`eventCount`、可选 `projection` 摘要（`rendererKind + slots`） | ~50–70 tokens | 目录粗筛：“这个组件跟当前任务有没有关系？能不能投影到页面？” |
| **`L1 · Index`** | `L0` + `commands[]` 索引（`id` + 1 句 `summary` + `mode` + `effect`）+ `emits[]` 事件索引（`type` + `summary`）+ 完整 `projection` 声明 | ~180–350 tokens | 能力定位：“准备调哪 1–2 个命令？或者要监听哪个事件？” |
| **`L2 · Contract`** | 按需传入 `commandIds?` / `eventTypes?`，返回指定命令的完整 `inputSchema`、`outputSchema`、`effect`、`preconditions`、`errorCodes`、`examples`，以及指定事件的 `payloadSchema` | 按需加载 | 精确构造合法入参或校验事件载荷 |

### 3.2 `health()` —— 诚实健康自检
Component 必须诚实回报自身实时状态，**绝不拿过期缓存冒充健康**：
- `active`：前置条件全部满足，可正常读写；
- `degraded`：部分只读/元数据仍可用，但核心上游或凭据异常（如 Google OAuth 令牌失效、`reasonCode: 'oauth_revoked'`，或本地目录挂载断开）；必须返回机器可读 `reasonCode` 与人类可读 `message`；
- `unavailable`：尚未完成基础配置（如 `.env.local` 缺少 OAuth Client ID，`reasonCode: 'not_configured'`）；
- `paused` / `disposed`：已被显式暂停或销毁。

### 3.3 `snapshot(options?)` —— 确定性切片与 O(1) 新鲜度探测协议
`snapshot()` 同时服务于 **前端视图投影**、**Chat MVP `ContextSnapshot`** 与 **Line 2 `Reference-Anchored Memory`**，因此必须具备以下四项确定性保障：

1. **双级 Revision 语义（`revisionStrength`）**：
   - **`strong`（强版本）**：适用于 `stateful` 本地组件（如 `core.purpose-doc` 对应 `SpaceOverview.version` 单调递增、`core.note` 基于修订号+内容哈希）。只要 `revision` 相同，内容 100% 逐字节一致；
   - **`weak`（弱版本）**：适用于 `reference-backed` 外部组件（如 `connector.google-calendar`、外部 MCP），由上游 `etag`、时间窗参数与响应内容哈希合成（如 `weak:sha256:...`），或附带 `staleAfterMs` 提示，提醒调用方（及 Coworker Memory）外部世界可能已变化。
2. **零载荷新鲜度探测（`ifNoneMatch`）**：
   - 调用方可传入上次记住的 `ifNoneMatch: observedRevision`；
   - 若组件确认当前状态未变（强版本精确相等，或上游返回 HTTP 304 / 相同 ETag），直接返回 `{ notModified: true, componentId, revision, revisionStrength, checkedAt }`，**不重复传输数万字节正文**；
   - 这让 Line 2 Coworker Memory 能在检索到旧锚定结论时，以接近零 Token / 零带宽成本验证新鲜度并在过期时触发重读或 `Abstain`。
3. **统一预算与截断声明（`budget`）**：
   - 支持标准预算选项 `{ maxBytes?, maxItems?, cursor? }` 与组件专属 `selector`（如时间窗、文件路径、消息范围）；
   - 当原始数据超出预算时，组件**绝不静默丢弃数据**，必须设置 `truncated: true`、返回 `totalEstimatedBytes?` / `nextCursor?`，让调用方明确看到截断边界。
4. **逐字节内容指纹（`contentHash`）**：
   - 非 `notModified` 响应必带 `contentHash`（规范化 JSON / UTF-8 文本的 `sha256`），保证任何上下文快照与记忆溯源均可逐字节复核。

### 3.4 `execute(commandId, args, ctx)` —— 有界同步原子执行
**一期执行模型定型**：统一采用 **有界同步 `Promise` + 强制超时（`timeoutMs`）+ 协作取消（`AbortSignal`）**，一期不引入异步 Job 状态机与轮询协议（避免过早复杂度；真正长耗时后台编排属于上层 Aggregate/Task 职责）。

单次 `execute()` 内部严格按四步执行：
1. **Contract Check**：按 `L2 inputSchema` 校验入参；不合法直接返回 `invalid_input`；
2. **Health, Precondition & Revision Check**：组件非 `active` 时诚实返回 `degraded` 或 `precondition_failed`；若调用携带 `expectedRevision` 且与当前版本不符，立即返回 `conflict`（附 `currentRevision`），**绝不静默覆盖**；
3. **Idempotency Check**：对 `idempotency: 'keyed'` 的写命令，以 `(componentId, commandId, ctx.idempotencyKey)` 查重：
   - 命中且入参指纹相同 → 直接回放上次已持久化的 `CommandResult`；
   - 命中但入参指纹不同 → 返回 `conflict`（防止误复用同一个 Key 执行不同写入）；
4. **Atomic Execution（带 `timeoutMs` / `AbortSignal`）**：执行领域逻辑，在单一持久化事务内更新状态、记录幂等回执，返回 `{ ok: true, revision?, revisionStrength?, data, inverse?, events? }`。

### 3.5 `lifecycle(action)` —— 规范生命周期
```text
registered ──(init)──▶ active ⇄ (pause / resume) ⇄ paused
                         │
                         ├──▶ degraded (外部依赖异常，恢复后自动回到 active)
                         ▼
                  (archive) archived ──(dispose)──▶ disposed (释放句柄，保留不可变 id 审计引用)
```

---

## 4. Command Library、客观 `EffectProfile` 与 `InverseHandle`

### 4.1 命令设计的三条铁律
1. **语义粒度对齐工作意图，不对齐底层存储**：暴露 `purpose.propose_patch`、`gcal.list_events`、`files.read_slice`，绝不暴露 `sql.exec` 或 `http.raw_request`。
2. **明确区分三种命令姿态（`mode`）**：
   - `read`：纯读取/计算，零状态变化；
   - `propose`：生成结构化变更草案（只写提案区，不改动主干真相）；
   - `mutate`：直接修改组件状态（或对外触发真实动作）。
3. **失败即信息**：每条命令显式声明可能返回的错误码与可重试语义，不抛含糊的 `"Internal Error"`。

### 4.2 客观效应声明（`EffectProfile`）—— 彻底解耦 Human Approval

> **核心架构决定（定稿）**：  
> **Component 契约中永久禁止出现 `requiresHumanApproval` 或任何硬编码审批开关。**  
> 本节的 `EffectProfile` 正式取代早期总纲草案中“组件静态声明审批门禁”的写法：审批是外层治理策略（取决于用户信任度、工作区规则、预算、甚至第三者复核），而**副作用是命令的客观物理属性**。

每条 Command 只诚实申报四个**客观物理维度（`EffectProfile`）**：

| 客观维度 | 可选值 | 回答的纯客观问题 |
| --- | --- | --- |
| **`mutation`** | `none` · `local` · `shared` · `external` | 是否改状态？影响面停留在局部草稿、工作区共享真相，还是越出 Thylas 触达外部系统？ |
| **`reversibility`** | `reversible` · `compensatable` · `irreversible` | 改完后能否一键精确恢复原状（`reversible`）、通过新操作补偿抵消（`compensatable`），还是覆水难收（`irreversible`）？ |
| **`idempotency`** | `inherent` · `keyed` · `non_idempotent` | 重复调用天然无害、需依赖 `idempotencyKey` 去重，还是上游无法保证幂等？ |
| **`cost`** | `free` · `low` · `medium` · `high` | 是否消耗显著外部 API 配额、算力或真实费用？ |

**架构解放**：外层治理与 Bus 读取 `EffectProfile` 后，可对 `local + reversible` 自动走 **Optimistic + Undo（先执行、随时一键撤销）**，对 `shared + reversible` 按工作区策略放行或留复核记录，仅对极少数 `external + irreversible` 按需引入人类确认或沙盒预演——**策略如何演化，Component 一行代码都不用改**。

### 4.3 `InverseHandle`（逆操作句柄）与并发冲突退化红线
- 凡声明 `reversibility: 'reversible'` 的 `mutate` / `propose` 命令，执行成功时**必须**在结果中返回自包含的 `inverse: InverseHandle`：
  ```ts
  // 示例：purpose.apply_patch 执行成功后将 revision 从 v3 推至 v4
  inverse: {
    commandId: 'purpose.rollback',
    args: { targetVersion: 3 },
    expectedRevision: 'v4',
    summary: 'Revert SpaceOverview back to version 3',
  }
  ```
- **并发撤销退化铁律（严防“回滚踩坏新数据”）**：
  - `InverseHandle` 强制携带执行完当刻的 `expectedRevision`（上例为 `v4`）；
  - 当人类或系统稍后触发撤销时，如果组件期间已被其他操作推进至 `v5`，组件执行 `inverse` 时**必须因 `expectedRevision` 不匹配而返回 `conflict`（含 `currentRevision: 'v5'`），绝不静默把 `v5` 覆盖回 `v3`**；
  - 冲突的处置权（重新计算补偿补丁、还是提示人类裁决）交由上层调用方。

---

## 5. `Event Declarations`（领域事件契约）

为了使上层 Bus 路由与 Aggregate 声明式连线可以静态校验，Component 必须把“我会发射什么事件”作为自身协议的一等组成部分：

1. **显式声明**：
   - `inspect('L1')` 返回 `emits: Array<{ type: string; summary: string }>`；
   - `inspect('L2')` 按需返回完整 `EventDefinition`（含 `payloadSchema` 与可选 `coalesceKey`——提示 Bus 短时间内同对象的连续事件可按哪个字段合并）。
2. **命名规范**：`<componentKind>.<past_tense_verb>`，例如 `purpose.patch_applied`、`thread.context_bound`、`files.item_updated`、`gcal.health_degraded`。
3. **严格边界**：Component 只产出纯数据 `ComponentDomainEvent`（随 `CommandResult.events` 返回，或在 `health()` 状态跃迁时通过宿主事件槽上报），**组件内部绝不保存订阅者列表、绝不直接调用另一个组件**。

---

## 6. `ProjectionSpec`（无 UI 耦合的前端语义投影协议）

Thread 页面与 Workspace 页面在 Thylas 中是可组合容器；但 Component 后端代码**严禁依赖 React、CSS 或任何 DOM 类型**。两者通过**语义槽位投影协议（Semantic Slot Projection）**彻底解耦：

### 6.1 四种标准投影槽位（`ProjectionSlot`）

| 槽位 | 视觉角色 | 典型使用场景 | 数据来源 |
| --- | --- | --- | --- |
| **`chip`** | 紧凑内联徽章（1 行） | Composer / Thread 顶部显式绑定栏（含健康灯与 revision 徽标） | `inspect('L0')` |
| **`card`** | 摘要卡片（限高） | Workspace 侧栏、Overview、Thread 附属上下文区 | `snapshot(slots.card.selector)` |
| **`panel`** | 完整交互工作面板 | Thread 可组合主画布、独立分栏视图 | `snapshot(slots.panel.selector)` + 派发 `interactiveCommands` |
| **`inspector`** | 审计与溯源详查抽屉 | 查看 `revision`、`contentHash`、历史版本、命令清单与 `EffectProfile` | `inspect('L1'/'L2')` + `snapshot()` |

### 6.2 工作方式与 Zero-UI Fallback 保障
- `projectable: true` 的组件在 `L1` 中声明 `projection: ProjectionSpec`，指明：
  - `rendererKind`：纯字符串语义键（如 `'purpose-overview' | 'calendar-agenda' | 'thread-stream' | 'file-shelf' | 'markdown-note'`）；
  - `slots`：支持的槽位清单及每个槽位默认传给 `snapshot()` 的 `selector` 与预算上限；
  - `interactiveCommands`：允许用户在该投影面板中通过按钮触发的命令 ID 白名单（前端交互本质上就是向 Bus 派发一条标准 `execute()`，与 Coworker 调用同轨同审）。
- **Zero-UI Fallback**：前端维护 `Map<rendererKind, ReactRenderer>` 注册表。若未来接入一个全新 `custom` 或 `mcp-bridged` 组件而前端尚未编写专属视图，宿主 UI 自动降级使用通用 Schema Card + Read-Only JSON/Markdown Inspector 渲染——**任何合法 Component 无需写一行前端代码即可立即可见、可查、可绑**。

---

## 7. 并发、幂等、错误语义与外部源安全红线

### 7.1 幂等去重存储契约
- `idempotency: 'keyed'` 的写命令由宿主 `IdempotencyStore` 按 `(componentId, commandId, idempotencyKey)` 持久化记录（建议默认保留 24 小时，并持久化 `{ argsHash, result, recordedAt }`）；
- 相同 Key + 相同 `argsHash` → 直接返回原 `result`（保证重试安全）；
- 相同 Key + 不同 `argsHash` → 返回 `conflict`（阻断逻辑 bug 导致的静默误重放）。

### 7.2 统一结构化错误集（9 类）

| Error Kind | 含义 | `retryable` | 推荐附带字段 |
| --- | --- | --- | --- |
| `invalid_input` | 入参不符合 `L2 inputSchema` | `false` | `details`（字段路径） |
| `precondition_failed` | 业务前置条件不满足（如组件 `paused`、提案已被消费） | `false` | `reasonCode` |
| `not_found` | 指定子对象（`fileId`、`eventId`、`patchId`）不存在 | `false` | — |
| `conflict` | `expectedRevision` 过期、逆操作撞上新版本、或幂等 Key 参数指纹冲突 | `true`（重读后决策） | `currentRevision` |
| `degraded` | 组件健康异常（如 OAuth 被撤销、本地目录断开） | `false`（需修复连接） | `reasonCode` |
| `rate_limited` | 触达外部 API 或组件自身限流 | `true` | `retryAfterMs` |
| `timeout` | 执行超过 `ctx.timeoutMs` 预算 | `true`（仅幂等命令安全重试） | — |
| `aborted` | 被调用方 `AbortSignal` 主动取消 | `false` | — |
| `upstream_error` | 外部服务 5xx 或网络故障 | `true` | `upstreamStatus?` |
| `internal_error` | 组件内部未预期异常 | `false` | `traceId` |

*(注：共 10 个枚举值，其中 `timeout` 与 `aborted` 专门服务于有界同步与取消控制。)*

### 7.3 `reference-backed` 外部组件四条红线
1. **引用不复制**：外部连接器只保存加密凭据句柄与最小元数据，绝不在本地私建全量镜像库；
2. **零凭据泄漏**：Access/Refresh Token、API Key、Cookie 明文**永不出现在** `inspect()`、`snapshot()`、`execute()` 结果、错误消息或 `events` 中；
3. **诚实降级**：上游返回 `401/invalid_grant` 时立即将组件健康态迁至 `degraded(reasonCode: 'oauth_revoked')` 并上抛 `degraded` 错误（精确对齐 `server/integrations/googleCalendar.ts` 中的 `GoogleOAuthError('revoked')`）；
4. **限流透传**：上游 `429` 必须映射为 `rate_limited` + `retryAfterMs`，禁止在组件内部无限死循环重试。

---

## 8. Phase 1 标准组件清册（5 个内置核心）+ `mcp-bridged` 通用适配规范

第一批落地锁定 **5 个覆盖全部核心形态的 Default Components**（直接复用 Thylas 现有代码底座，不推倒重来）；`core.board`、`core.gsc` 与 `core.coworker-memory` 作为第二批按同一规范接入。

### 8.1 Phase 1 内置 5 个标准 Component

#### 1. `core.thread`（Native · Stateful · Projectable · `strong` revision）
- **锚定现有模块**：[`src/lib/conversations.ts`](../../../src/lib/conversations.ts) & Chat MVP 持久化表
- **Scope**：`workspace` / `project` · **Projection**：`rendererKind: 'thread-stream'`（`chip / card / panel / inspector`）
- **For / NotFor**：承载持久对话、显式上下文绑定与字节级快照；不负责跨项目文件存储。
- **Command Library**：
  | Command | Mode | EffectProfile（`mut · rev · idem · cost`） | Inverse |
  | --- | --- | --- | --- |
  | `thread.read_messages` | `read` | `none · reversible · inherent · free` | — |
  | `thread.bind_context` | `mutate` | `local · reversible · keyed · free` | `thread.unbind_context` |
  | `thread.unbind_context` | `mutate` | `local · reversible · keyed · free` | `thread.bind_context` |
  | `thread.capture_snapshot` | `mutate` | `local · irreversible · keyed · free` | —（不可变审计快照） |
  | `thread.archive` | `mutate` | `shared · reversible · keyed · free` | `thread.reopen` |
  | `thread.reopen` | `mutate` | `shared · reversible · keyed · free` | `thread.archive` |
- **Declared Events**：`thread.context_bound`、`thread.context_unbound`、`thread.snapshot_captured`、`thread.archived`、`thread.reopened`

#### 2. `core.purpose-doc`（Native · Stateful · Projectable · `strong` revision）
- **锚定现有模块**：[`src/lib/space-overview.ts`](../../../src/lib/space-overview.ts)（直接复用 `SpaceOverview` 四字段、`SpaceRevision` 历史链与 `applySpaceUpdate`）
- **Scope**：`workspace` / `project` · **Projection**：`rendererKind: 'purpose-overview'`（`chip / card / panel / inspector`）
- **For / NotFor**：维护项目共享的 Purpose / Current Focus / Open Work / Next Focus 与版本历史；不存放原始长对话或大文件。
- **Command Library**：
  | Command | Mode | EffectProfile（`mut · rev · idem · cost`） | Inverse |
  | --- | --- | --- | --- |
  | `purpose.read` | `read` | `none · reversible · inherent · free` | — |
  | `purpose.list_revisions` | `read` | `none · reversible · inherent · free` | — |
  | `purpose.propose_patch` | `propose` | `local · reversible · keyed · free` | `purpose.dismiss_proposal` |
  | `purpose.apply_patch` | `mutate` | `shared · reversible · keyed · free` | `purpose.rollback` |
  | `purpose.rollback` | `mutate` | `shared · reversible · keyed · free` | `purpose.rollback`（回到回滚前版本） |
- **Declared Events**：`purpose.proposal_created`、`purpose.patch_applied`、`purpose.rolled_back`

#### 3. `core.files`（Native · Reference-Backed / Local Index · Projectable · `strong/weak` 混合）
- **锚定现有模块**：[`src/lib/files.ts`](../../../src/lib/files.ts) & `server/storage/`
- **Scope**：`workspace` / `project` · **Projection**：`rendererKind: 'file-shelf'`（`chip / card / panel / inspector`）
- **For / NotFor**：列出、按行/字节切片读取与管理工作区文件元数据；不直接充当全量向量搜索引擎。
- **Command Library**：
  | Command | Mode | EffectProfile（`mut · rev · idem · cost`） | Inverse |
  | --- | --- | --- | --- |
  | `files.list` | `read` | `none · reversible · inherent · free` | — |
  | `files.stat` | `read` | `none · reversible · inherent · free` | — |
  | `files.read_slice` | `read` | `none · reversible · inherent · free` | — |
  | `files.rename` | `mutate` | `shared · reversible · keyed · free` | `files.rename`（原名） |
  | `files.move` | `mutate` | `shared · reversible · keyed · free` | `files.move`（原路径） |
- **Declared Events**：`files.item_added`、`files.item_updated`、`files.item_renamed`、`files.item_removed`

#### 4. `core.note`（Native · Stateful · Projectable · `strong` revision）
- **锚定现有模块**：Workspace Notes & 对话 MVP 显式回存（带 `provenance` 字段契约，为未来 GSC Candidate 迁移留位）
- **Scope**：`workspace` / `project` / `thread` · **Projection**：`rendererKind: 'markdown-note'`（`chip / card / panel / inspector`）
- **For / NotFor**：承载结构化 Markdown 笔记、研究摘要与带 provenance 的对话回存产物；不存放大体积二进制文件。
- **Command Library**：
  | Command | Mode | EffectProfile（`mut · rev · idem · cost`） | Inverse |
  | --- | --- | --- | --- |
  | `note.read` | `read` | `none · reversible · inherent · free` | — |
  | `note.create` | `mutate` | `shared · reversible · keyed · free` | `note.archive` |
  | `note.update_section` | `mutate` | `shared · reversible · keyed · free` | `note.rollback` |
  | `note.propose_edit` | `propose` | `local · reversible · keyed · free` | `note.dismiss_proposal` |
  | `note.rollback` | `mutate` | `shared · reversible · keyed · free` | `note.rollback` |
  | `note.archive` | `mutate` | `shared · reversible · keyed · free` | `note.restore` |
- **Declared Events**：`note.created`、`note.updated`、`note.proposal_created`、`note.archived`

#### 5. `connector.google-calendar`（External-Connector · Reference-Backed · Projectable · `weak` revision）
- **锚定现有模块**：已完整交付并单测通过的 [`server/integrations/googleCalendar.ts`](../../../server/integrations/googleCalendar.ts) + [`src/lib/integrations.ts`](../../../src/lib/integrations.ts)
- **Scope**：`workspace`（按连接账号 ID 实例化，如 `cmp-gcal-<integrationId>`）· **Projection**：`rendererKind: 'calendar-agenda'`（`chip / card / panel / inspector`）
- **Health 精确映射**：`LiveIntegrationStatus`: `connected → active`、`expired / revoked / error → degraded(reasonCode)`、env 缺失 → `unavailable(reasonCode: 'not_configured')`
- **For / NotFor**：按需只读查询已授权 Google 日历列表与日程区间；绝不创建、修改、删除或发送日程邀请。
- **Command Library**：
  | Command | Mode | EffectProfile（`mut · rev · idem · cost`） | Inverse |
  | --- | --- | --- | --- |
  | `gcal.probe` | `read` | `none · reversible · inherent · low` | — |
  | `gcal.list_calendars` | `read` | `none · reversible · inherent · low` | — |
  | `gcal.list_events` | `read` | `none · reversible · inherent · low` | — |
- **Declared Events**：`gcal.health_degraded`、`gcal.health_recovered`

---

### 8.2 `mcp-bridged` 外部 MCP Server 通用适配规范

任何外部 MCP Server（本地 stdio 或远程 Streamable HTTP）接入 Thylas 时，由统一的 `McpBridgeComponent` 封装为标准 `ComponentInstance`，无需逐个手写包装代码：

| MCP 协议概念 | 映射到 Thylas Component | 强制安全与降级规则 |
| --- | --- | --- |
| **MCP Server 连接实例** | `ComponentInstance`（`origin: 'mcp-bridged'`，`statefulness: 'reference-backed'`） | `kind: 'mcp.<serverSlug>'`，`revisionStrength: 'weak'` |
| **MCP `tools/list`** | `L1 / L2 CommandDefinition[]`（命令 ID：`mcp.<slug>.<toolName>`） | 遵循下述**保守默认 `EffectProfile` 铁律** |
| **MCP `resources/read`** | `snapshot({ selector: { uri } })` | 强制按 `maxBytes` 截断并计算 `contentHash`，绝不无限吞入 |
| **MCP `ping` / 连接态** | `health()` | 断连、握手失败或鉴权失败立即回报 `degraded` |
| **UI 投影** | `projectable: true`（`rendererKind: 'generic-mcp'`，支持 `chip / inspector`） | 零前端代码即可通过 Zero-UI Fallback 展示工具表与只读资源 |

**保守默认 `EffectProfile` 铁律（防外部黑盒工具伪装无害）**：
- 若外部 MCP Tool **显式声明**了标准 MCP Tool Annotations 且 `readOnlyHint === true` → 可映射为 `mode: 'read'`, `mutation: 'none'`, `reversibility: 'reversible'`, `idempotency: 'inherent'`, `cost: 'low'`；
- 凡 **未声明 annotations** 或 `readOnlyHint !== true` 的外部 MCP Tool → 适配器**强制保守声明**为：
  `mode: 'mutate'`, `mutation: 'external'`, `reversibility: 'irreversible'`, `idempotency: 'non_idempotent'`, `cost: 'medium'`（除非显式标明 `idempotentHint: true` 才改为 `keyed`）。
- 绝不允许适配器替未知外部工具拍胸脯保证“局部可逆”。

---

## 9. 完整 TypeScript 共享契约（`src/lib/component.ts` 零依赖蓝图）

严格遵循 Thylas 现有 `D-006` 规范（纯类型与纯函数，零 DOM / Node / DB 依赖，前后端共同导入）：

```ts
/**
 * Unified canonical contract for Thylas Components (Line 1 · Unit 1 · v1.0).
 * Pure shared contract: zero DOM, zero React, zero storage/network coupling.
 */

export type ComponentStatefulness = 'stateful' | 'reference-backed' | 'stateless';
export type ComponentOrigin = 'native' | 'external-connector' | 'mcp-bridged' | 'custom';
export type ComponentHealthState = 'active' | 'degraded' | 'unavailable' | 'paused' | 'disposed';
export type RevisionStrength = 'strong' | 'weak';

export type ComponentScope =
  | { kind: 'global' }
  | { kind: 'workspace'; workspaceId: string }
  | { kind: 'project'; workspaceId: string; projectId: string }
  | { kind: 'thread'; workspaceId: string; threadId: string }
  | { kind: 'coworker-private'; coworkerId: string };

/** Objective physical side-effect facts — NEVER encodes approval policy. */
export type EffectProfile = {
  mutation: 'none' | 'local' | 'shared' | 'external';
  reversibility: 'reversible' | 'compensatable' | 'irreversible';
  idempotency: 'inherent' | 'keyed' | 'non_idempotent';
  cost: 'free' | 'low' | 'medium' | 'high';
};

export type CommandMode = 'read' | 'propose' | 'mutate';

export type ComponentErrorKind =
  | 'invalid_input'
  | 'precondition_failed'
  | 'not_found'
  | 'conflict'
  | 'degraded'
  | 'rate_limited'
  | 'timeout'
  | 'aborted'
  | 'upstream_error'
  | 'internal_error';

export type CommandExample = {
  label: string;
  args: Record<string, unknown>;
};

export type CommandSummary = {
  id: string;
  summary: string;
  mode: CommandMode;
  effect: EffectProfile;
};

export type CommandDefinition = CommandSummary & {
  inputSchema: Record<string, unknown>;
  outputSchema?: Record<string, unknown>;
  preconditions?: string[];
  errorCodes?: ComponentErrorKind[];
  examples?: CommandExample[];
};

export type EventSummary = {
  type: string;
  summary: string;
};

export type EventDefinition = EventSummary & {
  payloadSchema: Record<string, unknown>;
  /** Optional payload field Bus can use to coalesce rapid bursts. */
  coalesceKey?: string;
};

export type ProjectionSlot = 'chip' | 'card' | 'panel' | 'inspector';

export type ProjectionSlotConfig = {
  selector?: Record<string, unknown>;
  maxBytes?: number;
  maxItems?: number;
};

export type ProjectionSummary = {
  rendererKind: string;
  slots: ProjectionSlot[];
};

export type ProjectionSpec = ProjectionSummary & {
  slotConfigs?: Partial<Record<ProjectionSlot, ProjectionSlotConfig>>;
  /** Command IDs that UI controls inside this projection are allowed to dispatch. */
  interactiveCommands?: string[];
};

/** L0 · Card (~50–70 tokens) */
export type ComponentCard = {
  id: string;
  kind: string;
  version: string;
  statefulness: ComponentStatefulness;
  origin: ComponentOrigin;
  scope: ComponentScope;
  projectable: boolean;
  projectionSummary?: ProjectionSummary;
  health: ComponentHealthState;
  summary: string;
  forWork: string;
  notFor: string;
  tags: string[];
  commandCount: number;
  eventCount: number;
};

/** L1 · Index (~180–350 tokens) */
export type ComponentIndex = ComponentCard & {
  commands: CommandSummary[];
  emits: EventSummary[];
  projection?: ProjectionSpec;
};

/** L2 · Contract (on-demand detailed schemas) */
export type ComponentContract = ComponentCard & {
  commands: CommandDefinition[];
  emits: EventDefinition[];
  projection?: ProjectionSpec;
};

export type ComponentHealthReport = {
  state: ComponentHealthState;
  checkedAt: string;
  reasonCode?: string;
  message?: string;
};

export type SnapshotBudget = {
  maxBytes?: number;
  maxItems?: number;
  cursor?: string;
};

export type SnapshotOptions = {
  selector?: Record<string, unknown>;
  budget?: SnapshotBudget;
  /** O(1) freshness probe (used by Line 2 Reference-Anchored Memory & UI refresh). */
  ifNoneMatch?: string;
};

export type ComponentSnapshot<T = unknown> =
  | {
      notModified: true;
      componentId: string;
      revision: string;
      revisionStrength: RevisionStrength;
      checkedAt: string;
    }
  | {
      notModified: false;
      componentId: string;
      revision: string;
      revisionStrength: RevisionStrength;
      /** SHA-256 hex digest of normalized snapshot payload for byte-exact provenance. */
      contentHash: string;
      capturedAt: string;
      staleAfterMs?: number;
      truncated: boolean;
      totalEstimatedBytes?: number;
      nextCursor?: string;
      selector?: Record<string, unknown>;
      data: T;
    };

export type InverseHandle = {
  commandId: string;
  args: Record<string, unknown>;
  /** Mandatory optimistic guard so undo NEVER silently overwrites newer revisions. */
  expectedRevision: string;
  summary?: string;
};

export type ComponentDomainEvent = {
  type: string;
  occurredAt: string;
  payload: unknown;
};

export type CommandExecutionContext = {
  idempotencyKey: string;
  expectedRevision?: string;
  traceId: string;
  issuedAt: string;
  /** Bounded-sync execution ceiling in milliseconds (Phase 1 default: 15_000). */
  timeoutMs: number;
  signal?: AbortSignal;
};

export type ComponentError = {
  kind: ComponentErrorKind;
  message: string;
  retryable: boolean;
  reasonCode?: string;
  retryAfterMs?: number;
  currentRevision?: string;
  details?: unknown;
};

export type CommandResult<T = unknown> =
  | {
      ok: true;
      revision?: string;
      revisionStrength?: RevisionStrength;
      data: T;
      inverse?: InverseHandle;
      events?: ComponentDomainEvent[];
    }
  | {
      ok: false;
      error: ComponentError;
    };

export type ComponentLifecycleAction = 'init' | 'pause' | 'resume' | 'archive' | 'dispose';

/** Uniform runtime interface every Thylas ComponentInstance implements. */
export interface ComponentInstance {
  readonly id: string;
  readonly kind: string;
  readonly version: string;
  inspect(depth: 'L0'): ComponentCard;
  inspect(depth: 'L1'): ComponentIndex;
  inspect(depth: 'L2', filter?: { commandIds?: string[]; eventTypes?: string[] }): ComponentContract;
  health(): Promise<ComponentHealthReport>;
  snapshot<T = unknown>(options?: SnapshotOptions): Promise<ComponentSnapshot<T>>;
  execute<T = unknown>(
    commandId: string,
    args: Record<string, unknown>,
    ctx: CommandExecutionContext,
  ): Promise<CommandResult<T>>;
  lifecycle(action: ComponentLifecycleAction): Promise<void>;
}

/** Host-provided isolated dependencies injected at instantiation time. */
export interface ComponentRuntimeDeps {
  readonly instanceId: string;
  readonly scope: ComponentScope;
  nowIso(): string;
  sha256(input: string): string;
  readScopedState<T = unknown>(key: string): Promise<T | null>;
  writeScopedState<T = unknown>(key: string, value: T): Promise<void>;
  /** Persisted keyed-idempotency lookup scoped to (instanceId, commandId, key). */
  getIdempotentReceipt(commandId: string, key: string): Promise<{ argsHash: string; result: CommandResult } | null>;
  saveIdempotentReceipt(commandId: string, key: string, argsHash: string, result: CommandResult): Promise<void>;
  emitHealthTransition?(report: ComponentHealthReport): void;
}

/** Static blueprint registered into the Host ComponentRegistry. */
export interface ComponentDefinition<TConfig = Record<string, unknown>> {
  readonly kind: string;
  readonly version: string;
  readonly statefulness: ComponentStatefulness;
  readonly origin: ComponentOrigin;
  readonly configSchema: Record<string, unknown>;
  create(
    meta: { id: string; scope: ComponentScope },
    config: TConfig,
    deps: ComponentRuntimeDeps,
  ): ComponentInstance;
  migrate?(fromVersion: string, rawState: unknown): Promise<unknown>;
}
```

---

## 10. 工程落地结构与 Conformance 验收红线

### 10.1 推荐代码落位（遵循现有仓库布局）
```text
src/lib/component.ts                      ← §9 纯共享契约 + Schema/错误辅助函数（零依赖）
server/components/
├── registry.ts                           ← ComponentDefinition 注册表 + 实例工厂 + 依赖隔离注入
├── idempotency.ts                        ← (instanceId, commandId, key) 幂等持久化与指纹校验
├── conformance.test.ts                   ← 通用组件一致性测试套件（所有 Component 必跑）
├── core/
│   ├── purposeDoc.ts                     ← core.purpose-doc（包装 src/lib/space-overview.ts）
│   ├── thread.ts                         ← core.thread
│   ├── files.ts                          ← core.files
│   └── note.ts                           ← core.note
├── connectors/
│   └── googleCalendar.ts                 ← connector.google-calendar（包装 server/integrations/googleCalendar.ts）
└── mcp/
    └── mcpBridge.ts                      ← mcp-bridged 通用适配器 + 保守 EffectProfile 映射
```

### 10.2 通用 Conformance Test Suite（8 条强制不变量）
任何新增或内置 Component 合并前，必须直接传入 `runComponentConformanceSuite(factory)` 跑通以下 8 条契约单测：
1. **渐进披露完整性**：`L0` 仅含卡片字段且序列化长度受控；`L1` 包含全部命令与事件摘要；`L2` 按 `commandIds` 过滤精确返回完整 Schema；
2. **诚实健康降级**：模拟上游失效/配置缺失时，`health()` 必返 `degraded` / `unavailable` + `reasonCode`，且对应 `execute()` 拒绝返回假数据；
3. **`snapshot()` 确定性与 `ifNoneMatch` 零载荷探测**：连续两次无变更读取 `contentHash` 逐字节一致；携带 `ifNoneMatch: prev.revision` 时必返 `notModified: true`；超预算时必标 `truncated: true`；
4. **乐观并发保护**：携带过时 `expectedRevision` 执行 `mutate` 必返 `conflict` + `currentRevision`，且不改动原状态；
5. **幂等回放与同 Key 异参拦阻**：`keyed` 命令用同 Key 同入参重试返回一致回执；同 Key 不同入参返回 `conflict`；
6. **`InverseHandle` 回滚与并发冲突防覆盖**：`reversible` 写命令必返 `inverse`；立即回滚可精确恢复；若期间推进到新版本再执行旧 `inverse`，必返 `conflict` 而非静默覆盖；
7. **超时与取消响应**：超出 `timeoutMs` 返回 `timeout`；触发 `AbortSignal` 返回 `aborted`；
8. **凭据零泄漏审计**：全量扫描 `inspect`、`snapshot`、`execute` 返回值与 `events`，确认不包含注入的测试 Token/Secret 明文。

### 10.3 与后续独立单元的衔接点
本规范封板后，**Component 自身设计至此完整闭环**。后续逐一聚焦推进的相邻单元只需单向依赖本规范：
- **Line 1 · Unit 2（`03-bus-spec.md`）**：基于本规范的 `inspect / execute / events / EffectProfile`，设计三通道总线的发现索引、三层权限交集、治理策略路由（何时 Optimistic+Undo、何时审批）、事件合并与环路熔断；
- **Line 1 · Unit 3（`04-aggregate-spec.md`）**：基于 `ComponentInstance` + Bus 连线，定义 `Purpose Space`、`Project Workspace`、`Move UP Process` 等声明式集合体；
- **Line 2 · Stage 2（`02-coworker-memory-spec.md`）**：直接消费本规范的 `snapshot({ ifNoneMatch })` 与 `revisionStrength` 契约，落地 `Reference-Anchored Memory` 与 `Agent Procedural（Component Playbook）`。
